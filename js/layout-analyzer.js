/**
 * LayoutAnalyzer
 * 1. 考卷去陰影／去反光（OpenCV 式局部背景除法正規化 Division Normalization）
 * 2. 考卷四點透視變換拉平（Homography Perspective Warp）與自動歪斜校正（Deskew）
 * 3. 中文字元四邊形輪廓定位與字元尺度估算（解決拿近拍／拿遠拍／不同字體大小問題）
 * 4. 直書／橫書自動偵測與直書欄位重排
 */
(function (global) {
  'use strict';

  function createCanvas(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    return canvas;
  }

  function computeOtsuThreshold(gray) {
    const hist = new Uint32Array(256);
    for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
    const total = gray.length;
    let sum = 0;
    for (let t = 0; t < 256; t++) sum += t * hist[t];

    let sumB = 0;
    let wB = 0;
    let maxVar = -1;
    let threshold = 128;

    for (let t = 0; t < 256; t++) {
      wB += hist[t];
      if (wB === 0) continue;
      const wF = total - wB;
      if (wF === 0) break;
      sumB += t * hist[t];
      const mB = sumB / wB;
      const mF = (sum - sumB) / wF;
      const diff = mB - mF;
      const betweenVar = wB * wF * diff * diff;
      if (betweenVar > maxVar) {
        maxVar = betweenVar;
        threshold = t;
      }
    }
    return threshold;
  }

  function cropCanvas(sourceCanvas, normRect) {
    if (!normRect || normRect.w <= 0.01 || normRect.h <= 0.01) {
      return sourceCanvas;
    }
    const sx = Math.max(0, Math.round(normRect.x * sourceCanvas.width));
    const sy = Math.max(0, Math.round(normRect.y * sourceCanvas.height));
    const sw = Math.max(10, Math.min(sourceCanvas.width - sx, Math.round(normRect.w * sourceCanvas.width)));
    const sh = Math.max(10, Math.min(sourceCanvas.height - sy, Math.round(normRect.h * sourceCanvas.height)));

    const out = createCanvas(sw, sh);
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, sw, sh);
    ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
    return out;
  }

  function binarizeCanvas(sourceCanvas, maxDim = 900) {
    const scale = Math.min(1, maxDim / Math.max(sourceCanvas.width, sourceCanvas.height));
    const width = Math.max(1, Math.round(sourceCanvas.width * scale));
    const height = Math.max(1, Math.round(sourceCanvas.height * scale));

    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(sourceCanvas, 0, 0, width, height);

    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    const total = width * height;
    const gray = new Uint8Array(total);

    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      gray[p] = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) | 0;
    }

    const threshold = computeOtsuThreshold(gray);

    let darkBorder = 0;
    let borderCount = 0;
    for (let x = 0; x < width; x++) {
      if (gray[x] < threshold) darkBorder++;
      if (gray[(height - 1) * width + x] < threshold) darkBorder++;
      borderCount += 2;
    }
    for (let y = 0; y < height; y++) {
      if (gray[y * width] < threshold) darkBorder++;
      if (gray[y * width + (width - 1)] < threshold) darkBorder++;
      borderCount += 2;
    }
    const isDarkBg = darkBorder / Math.max(1, borderCount) > 0.65;

    const mask = new Uint8Array(total);
    let inkCount = 0;
    for (let p = 0; p < total; p++) {
      const isInk = isDarkBg ? gray[p] > threshold : gray[p] < threshold;
      if (isInk) {
        mask[p] = 1;
        inkCount++;
      }
    }

    return { width, height, mask, gray, threshold, isDarkBg, inkCount, scale };
  }

  /**
   * 解 8x8 線性方程組以求四點透視變換矩陣 (dst -> src Homography)
   */
  function solveHomography(srcPts, dstPts) {
    const A = [];
    const b = [];
    for (let i = 0; i < 4; i++) {
      const [X, Y] = dstPts[i];
      const [x, y] = srcPts[i];
      A.push([X, Y, 1, 0, 0, 0, -X * x, -Y * x]);
      b.push(x);
      A.push([0, 0, 0, X, Y, 1, -X * y, -Y * y]);
      b.push(y);
    }

    const n = 8;
    for (let col = 0; col < n; col++) {
      let pivot = col;
      for (let row = col + 1; row < n; row++) {
        if (Math.abs(A[row][col]) > Math.abs(A[pivot][col])) pivot = row;
      }
      if (Math.abs(A[pivot][col]) < 1e-10) return null;
      [A[col], A[pivot]] = [A[pivot], A[col]];
      [b[col], b[pivot]] = [b[pivot], b[col]];

      const div = A[col][col];
      for (let j = col; j < n; j++) A[col][j] /= div;
      b[col] /= div;

      for (let row = 0; row < n; row++) {
        if (row === col) continue;
        const factor = A[row][col];
        for (let j = col; j < n; j++) A[row][j] -= factor * A[col][j];
        b[row] -= factor * b[col];
      }
    }
    return [...b, 1];
  }

  /**
   * 若照片是在深色桌面上拍攝整張歪斜考卷，自動偵測考卷四角並執行透視變換拉平
   */
  function tryPerspectiveFlatten(sourceCanvas) {
    const maxSample = 360;
    const scale = Math.min(1, maxSample / Math.max(sourceCanvas.width, sourceCanvas.height));
    const sw = Math.max(32, Math.round(sourceCanvas.width * scale));
    const sh = Math.max(32, Math.round(sourceCanvas.height * scale));
    if (sw < 60 || sh < 60) return sourceCanvas;

    const tmp = createCanvas(sw, sh);
    const tCtx = tmp.getContext('2d', { willReadFrequently: true });
    tCtx.drawImage(sourceCanvas, 0, 0, sw, sh);
    const data = tCtx.getImageData(0, 0, sw, sh).data;
    const gray = new Uint8Array(sw * sh);
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      gray[p] = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) | 0;
    }

    const thresh = computeOtsuThreshold(gray);
    // 只有當四周邊緣明顯為深色桌面（>75% 暗色）且中間有大面積亮色紙張時才執行透視拉平
    let darkBorder = 0;
    let borderTotal = 0;
    for (let x = 0; x < sw; x++) {
      if (gray[x] < thresh) darkBorder++;
      if (gray[(sh - 1) * sw + x] < thresh) darkBorder++;
      borderTotal += 2;
    }
    for (let y = 0; y < sh; y++) {
      if (gray[y * sw] < thresh) darkBorder++;
      if (gray[y * sw + (sw - 1)] < thresh) darkBorder++;
      borderTotal += 2;
    }
    if (darkBorder / borderTotal < 0.78) return sourceCanvas;

    // 找最大亮色連通域（考卷紙張）及其四個極端角點 (x+y min/max, x-y min/max)
    const visited = new Uint8Array(sw * sh);
    const queue = new Int32Array(sw * sh);
    let bestArea = 0;
    let bestCorners = null;

    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const idx0 = y * sw + x;
        if (visited[idx0] || gray[idx0] <= thresh) continue;

        let head = 0, tail = 0;
        queue[tail++] = idx0;
        visited[idx0] = 1;
        let area = 0;

        let tl = [x, y], tr = [x, y], br = [x, y], bl = [x, y];
        let minSum = Infinity, maxSum = -Infinity, minDiff = Infinity, maxDiff = -Infinity;

        while (head < tail) {
          const idx = queue[head++];
          const cx = idx % sw;
          const cy = (idx - cx) / sw;
          area++;

          const sum = cx + cy;
          const diff = cx - cy;
          if (sum < minSum) { minSum = sum; tl = [cx, cy]; }
          if (sum > maxSum) { maxSum = sum; br = [cx, cy]; }
          if (diff > maxDiff) { maxDiff = diff; tr = [cx, cy]; }
          if (diff < minDiff) { minDiff = diff; bl = [cx, cy]; }

          if (cx > 0 && !visited[idx - 1] && gray[idx - 1] > thresh) { visited[idx - 1] = 1; queue[tail++] = idx - 1; }
          if (cx + 1 < sw && !visited[idx + 1] && gray[idx + 1] > thresh) { visited[idx + 1] = 1; queue[tail++] = idx + 1; }
          if (cy > 0 && !visited[idx - sw] && gray[idx - sw] > thresh) { visited[idx - sw] = 1; queue[tail++] = idx - sw; }
          if (cy + 1 < sh && !visited[idx + sw] && gray[idx + sw] > thresh) { visited[idx + sw] = 1; queue[tail++] = idx + sw; }
        }

        if (area > bestArea) {
          bestArea = area;
          bestCorners = [tl, tr, br, bl];
        }
      }
    }

    const areaRatio = bestArea / (sw * sh);
    if (!bestCorners || areaRatio < 0.25 || areaRatio > 0.94) return sourceCanvas;

    const inv = 1 / scale;
    const srcPts = bestCorners.map(([px, py]) => [px * inv, py * inv]);
    const topW = Math.hypot(srcPts[1][0] - srcPts[0][0], srcPts[1][1] - srcPts[0][1]);
    const botW = Math.hypot(srcPts[2][0] - srcPts[3][0], srcPts[2][1] - srcPts[3][1]);
    const leftH = Math.hypot(srcPts[3][0] - srcPts[0][0], srcPts[3][1] - srcPts[0][1]);
    const rightH = Math.hypot(srcPts[2][0] - srcPts[1][0], srcPts[2][1] - srcPts[1][1]);

    const dstW = Math.min(2200, Math.max(200, Math.round(Math.max(topW, botW))));
    const dstH = Math.min(2200, Math.max(200, Math.round(Math.max(leftH, rightH))));
    const dstPts = [[0, 0], [dstW - 1, 0], [dstW - 1, dstH - 1], [0, dstH - 1]];

    const H = solveHomography(srcPts, dstPts);
    if (!H) return sourceCanvas;

    const sCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
    const srcData = sCtx.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height).data;
    const sW = sourceCanvas.width;
    const sH = sourceCanvas.height;

    const out = createCanvas(dstW, dstH);
    const oCtx = out.getContext('2d');
    const outImg = oCtx.createImageData(dstW, dstH);
    const oData = outImg.data;

    for (let y = 0; y < dstH; y++) {
      for (let x = 0; x < dstW; x++) {
        const denom = H[6] * x + H[7] * y + 1;
        const sx = (H[0] * x + H[1] * y + H[2]) / denom;
        const sy = (H[3] * x + H[4] * y + H[5]) / denom;
        const oIdx = (y * dstW + x) * 4;

        if (sx >= 0 && sx < sW - 1 && sy >= 0 && sy < sH - 1) {
          const x0 = sx | 0;
          const y0 = sy | 0;
          const fx = sx - x0;
          const fy = sy - y0;
          const i00 = (y0 * sW + x0) * 4;
          const i10 = i00 + 4;
          const i01 = i00 + sW * 4;
          const i11 = i01 + 4;
          for (let c = 0; c < 3; c++) {
            const v0 = srcData[i00 + c] * (1 - fx) + srcData[i10 + c] * fx;
            const v1 = srcData[i01 + c] * (1 - fx) + srcData[i11 + c] * fx;
            oData[oIdx + c] = Math.round(v0 * (1 - fy) + v1 * fy);
          }
          oData[oIdx + 3] = 255;
        } else {
          oData[oIdx] = 255;
          oData[oIdx + 1] = 255;
          oData[oIdx + 2] = 255;
          oData[oIdx + 3] = 255;
        }
      }
    }
    oCtx.putImageData(outImg, 0, 0);
    return out;
  }

  /**
   * 偵測並自動校正歪斜角度（預設 -12° ~ +12°，可傳入 maxAngle 擴大容錯範圍）
   */
  function deskewCanvas(sourceCanvas, maxAngle = 12) {
    const bin = binarizeCanvas(sourceCanvas, 420);
    const { width, height, mask, inkCount } = bin;
    if (inkCount < 50) return sourceCanvas;

    const cx = width / 2;
    const cy = height / 2;

    function scoreAngle(deg) {
      const rad = (deg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const rowProj = new Uint32Array(height);
      const colProj = new Uint32Array(width);

      for (let y = 0; y < height; y += 2) {
        const dy = y - cy;
        const rowOff = y * width;
        for (let x = 0; x < width; x += 2) {
          if (!mask[rowOff + x]) continue;
          const dx = x - cx;
          const nx = Math.round(dx * cos - dy * sin + cx);
          const ny = Math.round(dx * sin + dy * cos + cy);
          if (ny >= 0 && ny < height) rowProj[ny]++;
          if (nx >= 0 && nx < width) colProj[nx]++;
        }
      }

      let rowEnergy = 0;
      for (let y = 0; y < height; y++) rowEnergy += rowProj[y] * rowProj[y];
      let colEnergy = 0;
      for (let x = 0; x < width; x++) colEnergy += colProj[x] * colProj[x];
      return Math.max(rowEnergy, colEnergy);
    }

    let bestAngle = 0;
    let bestScore = scoreAngle(0);
    for (let a = -maxAngle; a <= maxAngle; a += 2) {
      if (a === 0) continue;
      const s = scoreAngle(a);
      if (s > bestScore) {
        bestScore = s;
        bestAngle = a;
      }
    }

    const center = bestAngle;
    for (let a = center - 2; a <= center + 2; a += 0.5) {
      const s = scoreAngle(a);
      if (s > bestScore) {
        bestScore = s;
        bestAngle = a;
      }
    }

    if (Math.abs(bestAngle) < 0.6) return sourceCanvas;

    const rad = (bestAngle * Math.PI) / 180;
    const out = createCanvas(sourceCanvas.width, sourceCanvas.height);
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.translate(out.width / 2, out.height / 2);
    ctx.rotate(rad);
    ctx.drawImage(sourceCanvas, -sourceCanvas.width / 2, -sourceCanvas.height / 2);
    return out;
  }

  /**
   * 進階實驗功能：針對書頁弧度或考卷波浪彎曲進行分條垂直對齊拉平
   */
  function dewarpCurvedCanvas(sourceCanvas) {
    const bin = binarizeCanvas(sourceCanvas, 420);
    const { width, height, mask, inkCount } = bin;
    if (inkCount < 80 || width < 60 || height < 40) return sourceCanvas;

    const strips = 12;
    const stripW = Math.max(4, Math.floor(width / strips));
    const centroids = new Array(strips).fill(null);

    for (let s = 0; s < strips; s++) {
      const x0 = s * stripW;
      const x1 = s === strips - 1 ? width : (s + 1) * stripW;
      let sumY = 0;
      let cnt = 0;
      for (let y = 0; y < height; y += 2) {
        const rowOff = y * width;
        for (let x = x0; x < x1; x += 2) {
          if (mask[rowOff + x]) {
            sumY += y;
            cnt++;
          }
        }
      }
      if (cnt >= 8) centroids[s] = sumY / cnt;
    }

    const valid = centroids.filter((v) => v !== null);
    if (valid.length < 4) return sourceCanvas;
    const sorted = valid.slice().sort((a, b) => a - b);
    const medianY = sorted[Math.floor(sorted.length / 2)];

    const scaleY = sourceCanvas.height / height;
    const maxShift = Math.min(28, Math.round(sourceCanvas.height * 0.035));
    const shifts = centroids.map((c) => {
      if (c === null) return 0;
      const raw = (medianY - c) * scaleY * 0.65;
      return Math.max(-maxShift, Math.min(maxShift, raw));
    });

    // 平滑相鄰條帶位移，避免階梯斷層
    const smoothed = shifts.map((v, i) => {
      const prev = i > 0 ? shifts[i - 1] : v;
      const next = i < shifts.length - 1 ? shifts[i + 1] : v;
      return Math.round((prev + v * 2 + next) / 4);
    });

    if (smoothed.every((v) => Math.abs(v) < 2)) return sourceCanvas;

    const out = createCanvas(sourceCanvas.width, sourceCanvas.height);
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);

    const srcStripW = sourceCanvas.width / strips;
    for (let s = 0; s < strips; s++) {
      const sx = Math.floor(s * srcStripW);
      const sw = s === strips - 1 ? sourceCanvas.width - sx : Math.ceil(srcStripW);
      ctx.drawImage(sourceCanvas, sx, 0, sw, sourceCanvas.height, sx, smoothed[s], sw, sourceCanvas.height);
    }
    return out;
  }

  /**
   * OpenCV 風格「局部背景除法去陰影」(Division Illumination Normalization)
   * 有效消除檯燈陰影、紙張漸層與反光，同時完整保留淺色印刷字與鉛筆筆跡！
   */
  function removeIlluminationShadows(canvas) {
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const total = w * h;
    const gray = new Uint8Array(total);

    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      gray[p] = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) | 0;
    }

    // 在降採樣網格上進行 2D 最大值膨脹（抹除文字筆畫，取得純紙張背景亮度分佈）
    const cell = Math.max(8, Math.round(Math.min(w, h) / 48));
    const gw = Math.max(2, Math.ceil(w / cell));
    const gh = Math.max(2, Math.ceil(h / cell));
    const gridMax = new Uint8Array(gw * gh);

    for (let gy = 0; gy < gh; gy++) {
      const y0 = gy * cell;
      const y1 = Math.min(h, y0 + cell);
      for (let gx = 0; gx < gw; gx++) {
        const x0 = gx * cell;
        const x1 = Math.min(w, x0 + cell);
        let maxV = 0;
        for (let y = y0; y < y1; y += 2) {
          const rowOff = y * w;
          for (let x = x0; x < x1; x += 2) {
            if (gray[rowOff + x] > maxV) maxV = gray[rowOff + x];
          }
        }
        gridMax[gy * gw + gx] = Math.max(60, maxV);
      }
    }

    // 對背景網格做 3x3 平滑濾波，避免塊狀邊界
    const gridSmooth = new Float32Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        let sum = 0;
        let cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = gy + dy;
          if (ny < 0 || ny >= gh) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = gx + dx;
            if (nx < 0 || nx >= gw) continue;
            sum += gridMax[ny * gw + nx];
            cnt++;
          }
        }
        gridSmooth[gy * gw + gx] = sum / cnt;
      }
    }

    // 雙線性內插回原圖尺寸並做除法正規化
    for (let y = 0; y < h; y++) {
      const fy = (y + 0.5) / cell - 0.5;
      const gy0 = Math.max(0, Math.min(gh - 1, Math.floor(fy)));
      const gy1 = Math.min(gh - 1, gy0 + 1);
      const wy = Math.max(0, Math.min(1, fy - gy0));
      const rowOff = y * w;

      for (let x = 0; x < w; x++) {
        const fx = (x + 0.5) / cell - 0.5;
        const gx0 = Math.max(0, Math.min(gw - 1, Math.floor(fx)));
        const gx1 = Math.min(gw - 1, gx0 + 1);
        const wx = Math.max(0, Math.min(1, fx - gx0));

        const b00 = gridSmooth[gy0 * gw + gx0];
        const b10 = gridSmooth[gy0 * gw + gx1];
        const b01 = gridSmooth[gy1 * gw + gx0];
        const b11 = gridSmooth[gy1 * gw + gx1];
        const bg = (b00 * (1 - wx) + b10 * wx) * (1 - wy) + (b01 * (1 - wx) + b11 * wx) * wy;

        const g = gray[rowOff + x];
        let norm = (g / Math.max(50, bg)) * 252;
        if (norm >= 242) {
          norm = 255;
        } else {
          // 輕微加深字跡對比，讓鉛筆字與細字更清晰
          norm = Math.max(0, Math.round(Math.pow(norm / 242, 1.35) * 242));
        }

        const idx = (rowOff + x) * 4;
        data[idx] = norm;
        data[idx + 1] = norm;
        data[idx + 2] = norm;
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas;
  }

  /**
   * 定位圖中「四邊形方塊字」輪廓並估算中位數字元像素尺寸 (medianCharPx)
   * 用來動態決定最佳縮放倍率（解決拿近拍字太大、拿遠拍字太小的問題！）
   */
  function estimateCharGridScale(sourceCanvas) {
    const analysisMax = 1000;
    const bin = binarizeCanvas(sourceCanvas, analysisMax);
    const { width, height, mask, scale, inkCount } = bin;

    if (inkCount < 25) {
      return { medianCharPx: 34, charBoxes: [] };
    }

    // 輕微形態學閉運算 (半徑 1px)，讓同一個中文字的左右／上下部首聚合成一個方塊四邊形
    const closed = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
      const rowOff = y * width;
      for (let x = 0; x < width; x++) {
        if (mask[rowOff + x]) {
          closed[rowOff + x] = 1;
          if (x + 1 < width) closed[rowOff + x + 1] = 1;
          if (y + 1 < height) closed[rowOff + width + x] = 1;
        }
      }
    }

    const visited = new Uint8Array(width * height);
    const queue = new Int32Array(width * height);
    const sizes = [];
    const charBoxes = [];

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const start = y * width + x;
        if (visited[start] || !closed[start]) continue;

        let head = 0, tail = 0;
        queue[tail++] = start;
        visited[start] = 1;
        let minX = x, maxX = x, minY = y, maxY = y, area = 0;

        while (head < tail) {
          const idx = queue[head++];
          const cx = idx % width;
          const cy = (idx - cx) / width;
          area++;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;

          if (cx > 0 && !visited[idx - 1] && closed[idx - 1]) { visited[idx - 1] = 1; queue[tail++] = idx - 1; }
          if (cx + 1 < width && !visited[idx + 1] && closed[idx + 1]) { visited[idx + 1] = 1; queue[tail++] = idx + 1; }
          if (cy > 0 && !visited[idx - width] && closed[idx - width]) { visited[idx - width] = 1; queue[tail++] = idx - width; }
          if (cy + 1 < height && !visited[idx + width] && closed[idx + width]) { visited[idx + width] = 1; queue[tail++] = idx + width; }
        }

        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        const aspect = bw / bh;
        const fill = area / (bw * bh);

        // 篩選接近方塊字比例的輪廓（排除極小噪點、注音小點與超長表格線）
        if (bw >= 7 && bh >= 7 && bw < width * 0.35 && bh < height * 0.35 && aspect >= 0.42 && aspect <= 2.1 && fill >= 0.14 && fill <= 0.92) {
          const origSize = Math.max(bw, bh) / scale;
          sizes.push(origSize);
          charBoxes.push({
            x: minX / width,
            y: minY / height,
            w: bw / width,
            h: bh / height,
            sizePx: origSize
          });
        }
      }
    }

    if (sizes.length < 3) {
      return { medianCharPx: 34, charBoxes };
    }

    sizes.sort((a, b) => a - b);
    // 取第 65 百分位數（避免小標點或注音符號拉低中文字體尺寸估計）
    const p65 = sizes[Math.min(sizes.length - 1, Math.floor(sizes.length * 0.65))];
    return {
      medianCharPx: Math.max(10, Math.min(320, p65)),
      charBoxes
    };
  }

  /**
   * 影像前處理（整合：透視拉平 -> 歪斜校正 -> 字元尺度自適應縮放 -> 去陰影）
   */
  function preprocessForOCR(sourceCanvas, { highRes = false, paperBoost = false, deskew = false } = {}) {
    let working = sourceCanvas;
    if (deskew || paperBoost) {
      working = tryPerspectiveFlatten(working);
      working = deskewCanvas(working);
    }

    // 根據實際偵測到的方塊字大小決定最佳縮放倍率（目標字高 ~42px 供 OCR 引擎精準辨識）
    const { medianCharPx } = estimateCharGridScale(working);
    const targetCharPx = highRes ? 46 : 40;
    let scale = targetCharPx / Math.max(10, medianCharPx);

    const srcMax = Math.max(working.width, working.height);
    const maxAllowedDim = highRes ? 2600 : 2200;
    const minAllowedDim = highRes ? 900 : 700;

    if (srcMax * scale > maxAllowedDim) {
      scale = maxAllowedDim / srcMax;
    } else if (srcMax * scale < minAllowedDim) {
      scale = Math.min(3.0, minAllowedDim / srcMax);
    }

    const pad = (highRes || paperBoost) ? 24 : 12;
    const drawW = Math.max(1, Math.round(working.width * scale));
    const drawH = Math.max(1, Math.round(working.height * scale));
    const canvas = createCanvas(drawW + pad * 2, drawH + pad * 2);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(working, pad, pad, drawW, drawH);

    if (paperBoost) {
      removeIlluminationShadows(canvas);
    }

    return canvas;
  }

  function analyzeProjection(proj, start, end) {
    const len = end - start + 1;
    if (len <= 4) return { cv: 0, zeroRatio: 0, bandCount: 0, bands: [] };

    let sum = 0;
    let maxVal = 0;
    for (let i = start; i <= end; i++) {
      const v = proj[i];
      sum += v;
      if (v > maxVal) maxVal = v;
    }
    const mean = sum / len;
    if (mean <= 0 || maxVal <= 0) return { cv: 0, zeroRatio: 1, bandCount: 0, bands: [] };

    let variance = 0;
    let valleyCount = 0;
    const valleyThresh = Math.max(1, maxVal * 0.05);

    for (let i = start; i <= end; i++) {
      const d = proj[i] - mean;
      variance += d * d;
      if (proj[i] <= valleyThresh) valleyCount++;
    }
    const std = Math.sqrt(variance / len);
    const cv = std / mean;
    const zeroRatio = valleyCount / len;

    const bands = [];
    let inBand = false;
    let bandStart = 0;
    for (let i = start; i <= end; i++) {
      const active = proj[i] > valleyThresh;
      if (active && !inBand) {
        inBand = true;
        bandStart = i;
      } else if (!active && inBand) {
        if (i - bandStart >= 4) bands.push([bandStart, i - 1]);
        inBand = false;
      }
    }
    if (inBand && end - bandStart + 1 >= 4) bands.push([bandStart, end]);

    return { cv, zeroRatio, bandCount: bands.length, bands };
  }

  function mergeCloseBands(bands, maxGap) {
    if (bands.length <= 1) return bands.slice();
    const merged = [bands[0].slice()];
    for (let i = 1; i < bands.length; i++) {
      const prev = merged[merged.length - 1];
      const curr = bands[i];
      if (curr[0] - prev[1] - 1 <= maxGap) {
        prev[1] = curr[1];
      } else {
        merged.push(curr.slice());
      }
    }
    return merged;
  }

  function detectTextOrientation(sourceCanvas) {
    const bin = binarizeCanvas(sourceCanvas, 800);
    const { width, height, mask, inkCount } = bin;
    if (inkCount < 30) {
      return { orientation: 'horizontal', confidence: 0, details: { reason: 'low-ink' } };
    }

    const rowProj = new Uint32Array(height);
    const colProj = new Uint32Array(width);
    let minX = width, maxX = 0, minY = height, maxY = 0;

    for (let y = 0; y < height; y++) {
      const rowOffset = y * width;
      for (let x = 0; x < width; x++) {
        if (mask[rowOffset + x]) {
          rowProj[y]++;
          colProj[x]++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    const boxW = Math.max(1, maxX - minX + 1);
    const boxH = Math.max(1, maxY - minY + 1);
    const aspect = boxW / boxH;

    const rowStats = analyzeProjection(rowProj, minY, maxY);
    const colStats = analyzeProjection(colProj, minX, maxX);
    const estGap = Math.max(3, Math.round(Math.min(boxW, boxH) * 0.015));
    const hLines = mergeCloseBands(rowStats.bands, estGap);
    const vCols = mergeCloseBands(colStats.bands, estGap);

    if (hLines.length === 1 && aspect >= 2.0) {
      return { orientation: 'horizontal', confidence: 0.9, details: { aspect, hLines: 1 } };
    }
    if (vCols.length === 1 && aspect <= 0.5) {
      return { orientation: 'vertical', confidence: 0.9, details: { aspect, vCols: 1 } };
    }

    const horizScore = rowStats.cv * 1.1 + rowStats.zeroRatio * 2.4;
    const vertScore = colStats.cv * 1.1 + colStats.zeroRatio * 2.4;
    const diff = vertScore - horizScore;
    const totalScore = Math.max(0.01, horizScore + vertScore);
    const confidence = Math.min(0.98, (Math.abs(diff) / totalScore) * 1.6);
    const orientation = diff > 0.08 ? 'vertical' : 'horizontal';

    return { orientation, confidence, details: { horizScore, vertScore, aspect } };
  }

  /**
   * 直書欄位切分重排（同時自動略過直欄右側過窄的國語注音符號欄！）
   */
  function buildVerticalRepackedCanvas(sourceCanvas, { highRes = false, filterZhuyin = true } = {}) {
    const cleanCanvas = preprocessForOCR(sourceCanvas, { highRes });
    const bin = binarizeCanvas(cleanCanvas, 2000);
    const { width, height, mask, inkCount } = bin;

    if (inkCount < 40) {
      return { success: false, canvas: cleanCanvas, columnCount: 0, charCount: 0, columnRects: [] };
    }

    const colProj = new Uint32Array(width);
    for (let y = 0; y < height; y++) {
      const rowOffset = y * width;
      for (let x = 0; x < width; x++) {
        if (mask[rowOffset + x]) colProj[x]++;
      }
    }

    let maxColInk = 0;
    for (let x = 0; x < width; x++) {
      if (colProj[x] > maxColInk) maxColInk = colProj[x];
    }
    const colThresh = Math.max(1, Math.floor(maxColInk * 0.025));

    const rawCols = [];
    let inCol = false;
    let cStart = 0;
    for (let x = 0; x < width; x++) {
      if (colProj[x] > colThresh && !inCol) {
        inCol = true;
        cStart = x;
      } else if (colProj[x] <= colThresh && inCol) {
        if (x - cStart >= 3) rawCols.push([cStart, x - 1]);
        inCol = false;
      }
    }
    if (inCol && width - cStart >= 3) rawCols.push([cStart, width - 1]);
    if (rawCols.length === 0) {
      return { success: false, canvas: cleanCanvas, columnCount: 0, charCount: 0, columnRects: [] };
    }

    const gaps = [];
    for (let i = 1; i < rawCols.length; i++) {
      gaps.push(rawCols[i][0] - rawCols[i - 1][1] - 1);
    }

    let colMergeGap = Math.max(4, Math.round(width * 0.01));
    if (gaps.length >= 2) {
      const sortedGaps = gaps.slice().sort((a, b) => a - b);
      const maxGap = sortedGaps[sortedGaps.length - 1];
      colMergeGap = Math.max(colMergeGap, Math.round(maxGap * 0.28));
    }

    let columns = mergeCloseBands(rawCols, colMergeGap);
    const maxColW = Math.max(...columns.map((c) => c[1] - c[0] + 1));

    // 過濾過窄的注音符號副欄（寬度小於主字欄 44% 的細欄）與邊框線
    const minValidW = filterZhuyin ? Math.max(8, maxColW * 0.44) : Math.max(8, maxColW * 0.18);
    columns = columns.filter((c) => c[1] - c[0] + 1 >= minValidW);

    if (columns.length === 0) {
      return { success: false, canvas: cleanCanvas, columnCount: 0, charCount: 0, columnRects: [] };
    }

    // 直書由右至左排序
    columns.sort((a, b) => b[0] - a[0]);

    const columnChars = [];
    let totalChars = 0;

    for (const [x0, x1] of columns) {
      const colW = x1 - x0 + 1;
      const rowProj = new Uint32Array(height);
      for (let y = 0; y < height; y++) {
        const rowOffset = y * width;
        let cnt = 0;
        for (let x = x0; x <= x1; x++) {
          if (mask[rowOffset + x]) cnt++;
        }
        rowProj[y] = cnt;
      }

      const rawSegs = [];
      let inSeg = false;
      let yStart = 0;
      for (let y = 0; y < height; y++) {
        if (rowProj[y] > 0 && !inSeg) {
          inSeg = true;
          yStart = y;
        } else if (rowProj[y] === 0 && inSeg) {
          if (y - yStart >= 2) rawSegs.push([yStart, y - 1]);
          inSeg = false;
        }
      }
      if (inSeg && height - yStart >= 2) rawSegs.push([yStart, height - 1]);
      if (rawSegs.length === 0) continue;

      const mergedChars = [rawSegs[0].slice()];
      for (let i = 1; i < rawSegs.length; i++) {
        const prev = mergedChars[mergedChars.length - 1];
        const curr = rawSegs[i];
        const gap = curr[0] - prev[1] - 1;
        const combinedH = curr[1] - prev[0] + 1;
        if (gap <= colW * 0.38 && combinedH <= colW * 1.18) {
          prev[1] = curr[1];
        } else {
          mergedChars.push(curr.slice());
        }
      }

      const finalBoxes = [];
      for (const [y0, y1] of mergedChars) {
        const segH = y1 - y0 + 1;
        if (segH < Math.max(4, colW * 0.14)) continue;

        let bx0 = x1, bx1 = x0;
        for (let y = y0; y <= y1; y++) {
          const rowOffset = y * width;
          for (let x = x0; x <= x1; x++) {
            if (mask[rowOffset + x]) {
              if (x < bx0) bx0 = x;
              if (x > bx1) bx1 = x;
            }
          }
        }
        if (bx1 < bx0) continue;

        if (segH > colW * 1.75) {
          const pieces = Math.max(2, Math.round(segH / (colW * 1.05)));
          const step = segH / pieces;
          for (let k = 0; k < pieces; k++) {
            const py0 = Math.round(y0 + k * step);
            const py1 = Math.min(y1, Math.round(y0 + (k + 1) * step));
            finalBoxes.push({ x: bx0, y: py0, w: bx1 - bx0 + 1, h: py1 - py0 + 1 });
          }
        } else {
          finalBoxes.push({ x: bx0, y: y0, w: bx1 - bx0 + 1, h: segH });
        }
      }

      if (finalBoxes.length > 0) {
        columnChars.push({ colW, boxes: finalBoxes });
        totalChars += finalBoxes.length;
      }
    }

    if (columnChars.length === 0 || totalChars < 2) {
      return { success: false, canvas: cleanCanvas, columnCount: 0, charCount: 0, columnRects: [] };
    }

    const targetCell = 50;
    const charGap = 6;
    const lineGap = 32;
    const padding = 36;

    const maxCharsInCol = Math.max(...columnChars.map((c) => c.boxes.length));
    const outW = Math.min(4096, padding * 2 + maxCharsInCol * (targetCell + charGap));
    const outH = Math.min(4096, padding * 2 + columnChars.length * (targetCell + lineGap));

    const outCanvas = createCanvas(outW, outH);
    const outCtx = outCanvas.getContext('2d');
    outCtx.fillStyle = '#ffffff';
    outCtx.fillRect(0, 0, outW, outH);
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';

    const invScale = cleanCanvas.width / width;

    columnChars.forEach((col, lineIdx) => {
      const destY = padding + lineIdx * (targetCell + lineGap);
      let cursorX = padding;

      col.boxes.forEach((box) => {
        const sx = Math.max(0, Math.floor((box.x - 1) * invScale));
        const sy = Math.max(0, Math.floor((box.y - 1) * invScale));
        const sw = Math.min(cleanCanvas.width - sx, Math.ceil((box.w + 2) * invScale));
        const sh = Math.min(cleanCanvas.height - sy, Math.ceil((box.h + 2) * invScale));

        const refSize = Math.max(col.colW * invScale, sw, sh);
        const fitScale = (targetCell * 0.88) / Math.max(1, refSize);
        const dw = Math.max(4, Math.round(sw * fitScale));
        const dh = Math.max(4, Math.round(sh * fitScale));
        const dx = cursorX + Math.round((targetCell - dw) / 2);
        const dy = destY + Math.round((targetCell - dh) / 2);

        if (cursorX + targetCell <= outW - padding + charGap) {
          outCtx.drawImage(cleanCanvas, sx, sy, sw, sh, dx, dy, dw, dh);
        }
        cursorX += targetCell + charGap;
      });
    });

    const columnRects = columnChars.map((col) => {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const b of col.boxes) {
        if (b.x < minX) minX = b.x;
        if (b.y < minY) minY = b.y;
        if (b.x + b.w > maxX) maxX = b.x + b.w;
        if (b.y + b.h > maxY) maxY = b.y + b.h;
      }
      return {
        x: Math.max(0, minX / width),
        y: Math.max(0, minY / height),
        w: Math.min(1, (maxX - minX) / width),
        h: Math.min(1, (maxY - minY) / height)
      };
    });

    return {
      success: true,
      canvas: outCanvas,
      columnCount: columnChars.length,
      charCount: totalChars,
      columnRects,
      rowMeta: { padding, targetCell, lineGap }
    };
  }

  global.LayoutAnalyzer = {
    cropCanvas,
    tryPerspectiveFlatten,
    deskewCanvas,
    dewarpCurvedCanvas,
    removeIlluminationShadows,
    estimateCharGridScale,
    preprocessForOCR,
    detectTextOrientation,
    buildVerticalRepackedCanvas
  };
})(window);
