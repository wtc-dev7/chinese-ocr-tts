/**
 * PaddleOCR / RapidOCR (PP-OCRv6 / v5 / v4 / v3) 離線推論引擎
 * 整合四大考卷強化技術：
 * 1. 字元四邊形尺度自適應縮放 + 真實 DBNet Vatti 邊界外擴（解決拿近拍／拿遠拍／不同字體大小切字問題）
 * 2. 國語考卷「注音符號」過濾（小尺寸注音框濾除 + Unicode U+3100–U+312F 過濾）
 * 3. 多欄考卷 XY-Cut 區塊排序與直排（右至左）／橫排（左至右）重組
 * 4. 數學上下疊排分數偵測與標準 LaTeX \frac{a}{b} 重組
 */
(function (global) {
  'use strict';

  let activeVariant = null;
  let activeDictPath = null;
  let detSession = null;
  let recSession = null;
  let charDict = null;

  const VARIANT_CONFIG = {
    rapidocr_v6_exam: {
      det: './vendor/paddleocr/models/PP-OCRv6_small_det.onnx',
      rec: './vendor/paddleocr/models/PP-OCRv6_small_rec.onnx',
      dict: './vendor/paddleocr/models/ppocrv6_dict.txt',
      detThresh: 0.2,
      boxThresh: 0.45,
      unclipRatio: 1.55,
      examEnhance: true
    },
    rapidocr_v6: {
      det: './vendor/paddleocr/models/PP-OCRv6_small_det.onnx',
      rec: './vendor/paddleocr/models/PP-OCRv6_small_rec.onnx',
      dict: './vendor/paddleocr/models/ppocrv6_dict.txt',
      detThresh: 0.2,
      boxThresh: 0.45,
      unclipRatio: 1.55,
      examEnhance: false
    },
    rapidocr_v5: {
      det: './vendor/paddleocr/models/ch_PP-OCRv4_det_infer.onnx',
      rec: './vendor/paddleocr/models/ch_PP-OCRv5_rec_mobile_infer.onnx',
      dict: './vendor/paddleocr/models/ppocrv5_dict.txt',
      detThresh: 0.25,
      boxThresh: 0.45,
      unclipRatio: 1.65,
      examEnhance: true
    },
    rapidocr_v4: {
      det: './vendor/paddleocr/models/ch_PP-OCRv4_det_infer.onnx',
      rec: './vendor/paddleocr/models/ch_PP-OCRv4_rec_infer.onnx',
      dict: './vendor/paddleocr/models/ppocr_keys_v1.txt',
      detThresh: 0.25,
      boxThresh: 0.45,
      unclipRatio: 1.65,
      examEnhance: true
    },
    rapidocr_v3: {
      det: './vendor/paddleocr/models/ch_PP-OCRv3_det_infer.onnx',
      rec: './vendor/paddleocr/models/ch_PP-OCRv3_rec_infer.onnx',
      dict: './vendor/paddleocr/models/ppocr_keys_v1.txt',
      detThresh: 0.25,
      boxThresh: 0.45,
      unclipRatio: 1.65,
      examEnhance: false
    },
    paddleocr_v4: {
      det: './vendor/paddleocr/models/ch_PP-OCRv4_det_infer.onnx',
      rec: './vendor/paddleocr/models/ch_PP-OCRv4_rec_infer.onnx',
      dict: './vendor/paddleocr/models/ppocr_keys_v1.txt',
      detThresh: 0.25,
      boxThresh: 0.45,
      unclipRatio: 1.65,
      examEnhance: false
    },
    paddleocr_v4_paper: {
      det: './vendor/paddleocr/models/ch_PP-OCRv4_det_infer.onnx',
      rec: './vendor/paddleocr/models/ch_PP-OCRv4_rec_infer.onnx',
      dict: './vendor/paddleocr/models/ppocr_keys_v1.txt',
      detThresh: 0.25,
      boxThresh: 0.45,
      unclipRatio: 1.65,
      examEnhance: true
    },
    paddleocr_v3: {
      det: './vendor/paddleocr/models/ch_PP-OCRv3_det_infer.onnx',
      rec: './vendor/paddleocr/models/ch_PP-OCRv3_rec_infer.onnx',
      dict: './vendor/paddleocr/models/ppocr_keys_v1.txt',
      detThresh: 0.25,
      boxThresh: 0.45,
      unclipRatio: 1.65,
      examEnhance: false
    }
  };

  function resolveUrl(rel) {
    return new URL(rel, global.location.href).href;
  }

  function isZhuyinChar(ch) {
    if (!ch) return false;
    const code = ch.charCodeAt(0);
    return (code >= 0x3100 && code <= 0x312F) || (code >= 0x31A0 && code <= 0x31BF);
  }

  async function ensureInitialized(variant, onProgress) {
    const cfg = VARIANT_CONFIG[variant] || VARIANT_CONFIG.rapidocr_v6_exam;
    const modelKey = `${cfg.det}|${cfg.rec}`;
    if (detSession && recSession && charDict && activeVariant === modelKey && activeDictPath === cfg.dict) {
      return cfg;
    }

    if (!global.ort) {
      throw new Error('ONNX Runtime 尚未載入，請重新整理頁面。');
    }

    global.ort.env.wasm.wasmPaths = resolveUrl('./vendor/paddleocr/ort/');
    global.ort.env.wasm.numThreads = 1;

    if (!charDict || activeDictPath !== cfg.dict) {
      if (onProgress) onProgress('正在載入模型字典…', 12);
      const dictResp = await fetch(resolveUrl(cfg.dict));
      if (!dictResp.ok) throw new Error('無法讀取模型字典檔');
      const dictText = await dictResp.text();
      charDict = dictText.split(/\r\n|\r|\n/);
      if (charDict.length > 0 && charDict[charDict.length - 1] === '') {
        charDict.pop();
      }
      if (charDict[charDict.length - 1] !== ' ') {
        charDict.push(' ');
      }
      activeDictPath = cfg.dict;
    }

    if (activeVariant !== modelKey) {
      if (onProgress) onProgress('正在載入文字偵測模型 (det)…', 24);
      detSession = await global.ort.InferenceSession.create(
        resolveUrl(cfg.det),
        { executionProviders: ['wasm'] }
      );

      if (onProgress) onProgress('正在載入文字辨識模型 (rec)…', 42);
      recSession = await global.ort.InferenceSession.create(
        resolveUrl(cfg.rec),
        { executionProviders: ['wasm'] }
      );
      activeVariant = modelKey;
    }

    return cfg;
  }

  /**
   * 轉為 BGR NCHW Float32Array（嚴格對應 PaddleOCR inference.yml 之 BGR 通道順序）
   */
  function canvasToTensorData(canvas, mean, std) {
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const data = ctx.getImageData(0, 0, w, h).data;
    const planeSize = w * h;
    const out = new Float32Array(3 * planeSize);

    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const r = data[i] / 255;
      const g = data[i + 1] / 255;
      const b = data[i + 2] / 255;
      out[p] = (b - mean[0]) / std[0];
      out[planeSize + p] = (g - mean[1]) / std[1];
      out[2 * planeSize + p] = (r - mean[2]) / std[2];
    }
    return out;
  }

  /**
   * DBPostProcess 連通域擷取 + 真實 Vatti 周長面積比外擴 (unclipDist = area * unclipRatio / perimeter)
   * 徹底解決原本上下筆畫被切邊導致中文字辨識錯誤的問題！
   */
  function extractBoxesFromDetMap(probData, mapW, mapH, { thresh = 0.22, boxThresh = 0.45, unclipRatio = 1.6 } = {}) {
    const visited = new Uint8Array(mapW * mapH);
    const queue = new Int32Array(mapW * mapH);
    const boxes = [];

    for (let y = 0; y < mapH; y++) {
      for (let x = 0; x < mapW; x++) {
        const startIdx = y * mapW + x;
        if (visited[startIdx] || probData[startIdx] <= thresh) continue;

        let head = 0;
        let tail = 0;
        queue[tail++] = startIdx;
        visited[startIdx] = 1;

        let minX = x, maxX = x, minY = y, maxY = y;
        let area = 0;
        let boundary = 0;
        let probSum = 0;

        while (head < tail) {
          const idx = queue[head++];
          const cx = idx % mapW;
          const cy = (idx - cx) / mapW;
          area++;
          probSum += probData[idx];

          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;

          let isEdge = false;
          if (cx > 0) {
            if (probData[idx - 1] > thresh) {
              if (!visited[idx - 1]) { visited[idx - 1] = 1; queue[tail++] = idx - 1; }
            } else isEdge = true;
          } else isEdge = true;

          if (cx + 1 < mapW) {
            if (probData[idx + 1] > thresh) {
              if (!visited[idx + 1]) { visited[idx + 1] = 1; queue[tail++] = idx + 1; }
            } else isEdge = true;
          } else isEdge = true;

          if (cy > 0) {
            if (probData[idx - mapW] > thresh) {
              if (!visited[idx - mapW]) { visited[idx - mapW] = 1; queue[tail++] = idx - mapW; }
            } else isEdge = true;
          } else isEdge = true;

          if (cy + 1 < mapH) {
            if (probData[idx + mapW] > thresh) {
              if (!visited[idx + mapW]) { visited[idx + mapW] = 1; queue[tail++] = idx + mapW; }
            } else isEdge = true;
          } else isEdge = true;

          if (isEdge) boundary++;
        }

        const meanProb = probSum / Math.max(1, area);
        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;

        if (area >= 9 && meanProb >= boxThresh && Math.min(bw, bh) >= 2) {
          // 計算 DBNet 幾何外擴距離 D = Area * unclipRatio / Perimeter
          const perim = Math.max(boundary, 2 * (bw + bh) * 0.85);
          const unclipDist = Math.max(3, Math.round((area * unclipRatio) / Math.max(1, perim)));
          const padX = unclipDist + 2;
          const padY = unclipDist + 1;

          const x0 = Math.max(0, minX - padX);
          const y0 = Math.max(0, minY - padY);
          const x1 = Math.min(mapW, maxX + 1 + padX);
          const y1 = Math.min(mapH, maxY + 1 + padY);
          boxes.push({ x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, score: meanProb });
        }
      }
    }

    return boxes;
  }

  /**
   * 過濾國語考卷中獨立在主字行／字欄旁邊的「小尺寸注音符號框」
   */
  function filterRubyZhuyinBoxes(boxes, isVertical) {
    if (boxes.length < 3) return boxes;

    const thicknesses = boxes.map((b) => (isVertical ? b.w : b.h)).sort((a, b) => a - b);
    const p70 = thicknesses[Math.min(thicknesses.length - 1, Math.floor(thicknesses.length * 0.7))];
    if (p70 < 10) return boxes;

    return boxes.filter((b) => {
      const thick = isVertical ? b.w : b.h;
      // 若單一框高度明顯小於主字行（< 66%）且寬度很短（< 1.35 倍行高），檢查是否為上下疊排的分數分子／分母，否則視為旁註／注音排除
      if (thick < p70 * 0.66 && Math.max(b.w, b.h) < p70 * 1.35) {
        const hasVerticalStackPartner = boxes.some((other) => {
          if (other === b) return false;
          const sameX = Math.abs((other.x0 + other.x1) / 2 - (b.x0 + b.x1) / 2) < p70 * 0.75;
          const cyDiff = Math.abs((other.y0 + other.y1) / 2 - (b.y0 + b.y1) / 2);
          return sameX && cyDiff > p70 * 0.3 && cyDiff < p70 * 1.8 && Math.max(other.w, other.h) < p70 * 1.35;
        });
        if (!hasVerticalStackPartner) return false;
      }

      if (isVertical && thick < p70 * 0.48) {
        const hasLeftMainCol = boxes.some((other) =>
          other !== b &&
          other.w >= p70 * 0.68 &&
          b.x0 >= other.x1 - b.w * 0.5 &&
          b.x0 <= other.x1 + p70 * 0.7 &&
          Math.min(b.y1, other.y1) - Math.max(b.y0, other.y0) > Math.min(b.h, other.h) * 0.35
        );
        if (hasLeftMainCol) return false;
      }

      return true;
    });
  }

  /**
   * 多欄考卷 XY-Cut 與橫書／直書座標排序演算法
   * 支援：數學／社會考卷左右兩欄分欄閱讀、直書由右至左閱讀
   */
  function sortBoxesByLayout(boxes, isVertical, mapW) {
    if (boxes.length <= 1) return boxes.slice();

    if (isVertical) {
      const colWidths = boxes.map((b) => b.w).sort((a, b) => a - b);
      const medW = colWidths[Math.floor(colWidths.length / 2)] || 20;
      return boxes.slice().sort((a, b) => {
        const cxa = (a.x0 + a.x1) / 2;
        const cxb = (b.x0 + b.x1) / 2;
        if (Math.abs(cxa - cxb) <= medW * 0.55) {
          return a.y0 - b.y0;
        }
        return cxb - cxa; // 右至左
      });
    }

    // 橫書：使用遞迴 XY-Cut 偵測左右雙欄／多欄版面
    const heights = boxes.map((b) => b.h).sort((a, b) => a - b);
    const medH = heights[Math.floor(heights.length / 2)] || 20;

    function sortSingleColumnHoriz(group) {
      return group.slice().sort((a, b) => {
        const overlapY = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
        if (overlapY > Math.min(a.h, b.h) * 0.42) {
          return a.x0 - b.x0;
        }
        return a.y0 - b.y0;
      });
    }

    function xyCutHoriz(group) {
      if (group.length <= 3) return sortSingleColumnHoriz(group);

      let minX = Infinity, maxX = -Infinity;
      for (const b of group) {
        if (b.x0 < minX) minX = b.x0;
        if (b.x1 > maxX) maxX = b.x1;
      }
      const spanW = maxX - minX;
      if (spanW < mapW * 0.45) return sortSingleColumnHoriz(group);

      // 先分離橫跨兩欄的頂部大標題行（寬度 > 65% spanW 且位於上方）
      const sortedY = group.slice().sort((a, b) => a.y0 - b.y0);
      const headerBoxes = [];
      let idx = 0;
      while (idx < sortedY.length && sortedY[idx].w > spanW * 0.65) {
        headerBoxes.push(sortedY[idx]);
        idx++;
      }
      const rest = sortedY.slice(idx);
      if (rest.length <= 3) {
        return [...sortSingleColumnHoriz(headerBoxes), ...sortSingleColumnHoriz(rest)];
      }

      // 在中央 25%~75% 範圍尋找完全沒有文字框穿過的垂直分欄空白溝 (gutter)
      const colHist = new Uint16Array(mapW);
      for (const b of rest) {
        const sx = Math.max(0, Math.floor(b.x0));
        const ex = Math.min(mapW - 1, Math.ceil(b.x1));
        for (let x = sx; x <= ex; x++) colHist[x]++;
      }

      const searchStart = Math.max(0, Math.floor(minX + spanW * 0.25));
      const searchEnd = Math.min(mapW - 1, Math.ceil(minX + spanW * 0.75));

      let bestGapStart = -1;
      let bestGapLen = 0;
      let curStart = -1;
      for (let x = searchStart; x <= searchEnd; x++) {
        if (colHist[x] === 0) {
          if (curStart === -1) curStart = x;
        } else if (curStart !== -1) {
          if (x - curStart > bestGapLen) {
            bestGapLen = x - curStart;
            bestGapStart = curStart;
          }
          curStart = -1;
        }
      }
      if (curStart !== -1 && searchEnd - curStart + 1 > bestGapLen) {
        bestGapLen = searchEnd - curStart + 1;
        bestGapStart = curStart;
      }

      // 分欄溝寬度需大於 1.5 倍行高，且左右兩側都至少有 2 個文字框才視為真正的多欄考卷
      if (bestGapLen >= Math.max(12, medH * 1.5)) {
        const splitX = bestGapStart + bestGapLen / 2;
        const leftCol = rest.filter((b) => (b.x0 + b.x1) / 2 < splitX);
        const rightCol = rest.filter((b) => (b.x0 + b.x1) / 2 >= splitX);
        if (leftCol.length >= 2 && rightCol.length >= 2) {
          return [
            ...sortSingleColumnHoriz(headerBoxes),
            ...xyCutHoriz(leftCol),
            ...xyCutHoriz(rightCol)
          ];
        }
      }

      return [...sortSingleColumnHoriz(headerBoxes), ...sortSingleColumnHoriz(rest)];
    }

    return xyCutHoriz(boxes);
  }

  /**
   * CTC 解碼（支援過濾國語注音符號）
   */
  function decodeCTC(logits, T, C, filterZhuyin = true) {
    const chars = [];
    let prevIdx = 0;

    let sum0 = 0;
    for (let c = 0; c < C; c++) sum0 += logits[c];
    const isProb = sum0 > 0.95 && sum0 < 1.05;

    for (let t = 0; t < T; t++) {
      const offset = t * C;
      let bestIdx = 0;
      let bestVal = -Infinity;

      for (let c = 0; c < C; c++) {
        const v = logits[offset + c];
        if (v > bestVal) {
          bestVal = v;
          bestIdx = c;
        }
      }

      if (bestIdx !== 0 && bestIdx !== prevIdx) {
        let prob = bestVal;
        if (!isProb) {
          let expSum = 0;
          for (let c = 0; c < C; c++) {
            expSum += Math.exp(logits[offset + c] - bestVal);
          }
          prob = 1 / expSum;
        }
        const dictIdx = bestIdx - 1;
        const ch = dictIdx >= 0 && dictIdx < charDict.length ? charDict[dictIdx] : '';
        if (ch && (!filterZhuyin || !isZhuyinChar(ch))) {
          chars.push({
            ch,
            conf: Math.max(1, Math.min(100, Math.round(prob * 100))),
            tStart: t,
            tEnd: t + 1
          });
        }
      }
      prevIdx = bestIdx;
    }

    return { chars, totalSteps: T };
  }

  /**
   * 檢查兩個上下對齊的短數值框之間是否有水平「分數線」，若有則重組為標準 LaTeX \frac{分子}{分母}
   */
  function reconstructMathFractions(lines, workCanvas) {
    if (lines.length < 2) return lines;

    const w = workCanvas.width;
    const h = workCanvas.height;
    const ctx = workCanvas.getContext('2d', { willReadFrequently: true });
    const used = new Set();
    const result = [];

    const isMathToken = (s) => /^[0-9a-zA-Z+\-()xyzXYZπ√]+$/.test(s.trim()) && s.trim().length <= 6;

    function hasFractionBarBetween(topBox, botBox) {
      const x0 = Math.max(0, Math.floor(Math.min(topBox.x, botBox.x) * w));
      const x1 = Math.min(w - 1, Math.ceil(Math.max(topBox.x + topBox.w, botBox.x + botBox.w) * w));
      const cyTop = (topBox.y + topBox.h / 2) * h;
      const cyBot = (botBox.y + botBox.h / 2) * h;
      const span = cyBot - cyTop;
      const y0 = Math.max(0, Math.floor(cyTop + span * 0.22));
      const y1 = Math.min(h - 1, Math.ceil(cyBot - span * 0.22));
      const barW = x1 - x0 + 1;
      const barH = y1 - y0 + 1;
      if (barW < 5 || barH < 2 || barH > h * 0.15) return false;

      const patch = ctx.getImageData(x0, y0, barW, barH).data;
      for (let ry = 0; ry < barH; ry++) {
        let darkCount = 0;
        for (let rx = 0; rx < barW; rx++) {
          const idx = (ry * barW + rx) * 4;
          const g = 0.299 * patch[idx] + 0.587 * patch[idx + 1] + 0.114 * patch[idx + 2];
          if (g < 185) darkCount++;
        }
        if (darkCount / barW >= 0.5) return true;
      }
      return false;
    }

    // 找出分子與分母配對（保留原本多欄順序！）
    const fracMap = new Map();
    for (let i = 0; i < lines.length; i++) {
      if (used.has(i) || !isMathToken(lines[i].text)) continue;
      const top = lines[i];

      for (let j = 0; j < lines.length; j++) {
        if (i === j || used.has(j) || !isMathToken(lines[j].text)) continue;
        const bot = lines[j];
        const cyTop = top.bbox.y + top.bbox.h / 2;
        const cyBot = bot.bbox.y + bot.bbox.h / 2;
        if (cyBot <= cyTop) continue;

        const maxH = Math.max(top.bbox.h, bot.bbox.h);
        if (cyBot - cyTop > maxH * 2.1) continue;

        const cxTop = top.bbox.x + top.bbox.w / 2;
        const cxBot = bot.bbox.x + bot.bbox.w / 2;
        const maxW = Math.max(top.bbox.w, bot.bbox.w);
        if (Math.abs(cxTop - cxBot) > maxW * 0.75) continue;

        if (hasFractionBarBetween(top.bbox, bot.bbox)) {
          used.add(i);
          used.add(j);
          const fx = Math.min(top.bbox.x, bot.bbox.x);
          const fy = top.bbox.y;
          const fw = Math.max(top.bbox.x + top.bbox.w, bot.bbox.x + bot.bbox.w) - fx;
          const fh = bot.bbox.y + bot.bbox.h - fy;
          const latex = `\\frac{${top.text.trim()}}{${bot.text.trim()}}`;
          const conf = Math.round((top.confidence + bot.confidence) / 2);
          const fracBox = { x: fx, y: fy, w: fw, h: fh };
          fracMap.set(Math.min(i, j), {
            text: latex,
            chars: Array.from(latex).map((ch) => ({ ch, conf })),
            wordBoxes: [{ startChar: 0, endChar: latex.length, bbox: fracBox }],
            confidence: conf,
            bbox: fracBox,
            isFraction: true
          });
          break;
        }
      }
    }

    for (let i = 0; i < lines.length; i++) {
      if (fracMap.has(i)) result.push(fracMap.get(i));
      if (!used.has(i)) result.push(lines[i]);
    }

    // 將同一欄、同一行（垂直中心接近且水平相鄰）的數學分數與前後文字合併，並清除被誤當成減號的分數線殘影
    if (fracMap.size > 0 && result.length > 1) {
      const mergedRows = [];
      let k = 0;
      while (k < result.length) {
        // 收集與目前元素處於同一水平行且同欄（x 間距小於 0.18）的區段
        const rowGroup = [result[k]];
        let m = k + 1;
        while (m < result.length) {
          const ref = rowGroup[0];
          const cand = result[m];
          const cyRef = ref.bbox.y + ref.bbox.h / 2;
          const cyCand = cand.bbox.y + cand.bbox.h / 2;
          const closeY = Math.abs(cyRef - cyCand) <= Math.max(ref.bbox.h, cand.bbox.h) * 0.55;
          const minXGroup = Math.min(...rowGroup.map((r) => r.bbox.x));
          const maxXGroup = Math.max(...rowGroup.map((r) => r.bbox.x + r.bbox.w));
          const xDist = Math.max(0, cand.bbox.x - maxXGroup, minXGroup - (cand.bbox.x + cand.bbox.w));

          if (closeY && xDist < 0.16) {
            rowGroup.push(cand);
            m++;
          } else {
            break;
          }
        }

        if (rowGroup.length > 1 && rowGroup.some((r) => r.isFraction)) {
          rowGroup.sort((a, b) => a.bbox.x - b.bbox.x);
          const base = { ...rowGroup[0], chars: rowGroup[0].chars.slice(), wordBoxes: rowGroup[0].wordBoxes.slice() };
          for (let g = 1; g < rowGroup.length; g++) {
            const prevWasFrac = rowGroup[g - 1].isFraction;
            let currChars = rowGroup[g].chars.slice();
            // 若前一個是剛重組的分數，且當前片段開頭是分數線延伸出來的 '-' 或 '—'，自動剔除該殘影
            if (prevWasFrac && currChars.length > 1 && (currChars[0].ch === '-' || currChars[0].ch === '—')) {
              currChars.shift();
            }
            const offset = base.chars.length;
            base.chars.push(...currChars);
            rowGroup[g].wordBoxes.forEach((wb) => {
              base.wordBoxes.push({
                startChar: wb.startChar + offset,
                endChar: wb.endChar + offset,
                bbox: wb.bbox
              });
            });
            const nx = Math.min(base.bbox.x, rowGroup[g].bbox.x);
            const ny = Math.min(base.bbox.y, rowGroup[g].bbox.y);
            base.bbox = {
              x: nx,
              y: ny,
              w: Math.max(base.bbox.x + base.bbox.w, rowGroup[g].bbox.x + rowGroup[g].bbox.w) - nx,
              h: Math.max(base.bbox.y + base.bbox.h, rowGroup[g].bbox.y + rowGroup[g].bbox.h) - ny
            };
          }
          base.text = base.chars.map((c) => c.ch).join('');
          mergedRows.push(base);
        } else {
          mergedRows.push(...rowGroup);
        }
        k = m;
      }
      return mergedRows;
    }

    return result;
  }

  /**
   * 執行 RapidOCR / PaddleOCR 推論
   */
  async function recognize(sourceCanvas, { variant = 'rapidocr_v6_exam', direction = 'auto', examEnhance = null, onProgress = null } = {}) {
    const cfg = await ensureInitialized(variant, onProgress);
    const useEnhance = examEnhance !== null ? examEnhance : cfg.examEnhance;

    let workCanvas = sourceCanvas;
    if (useEnhance && global.LayoutAnalyzer) {
      if (onProgress) onProgress('正在拉平考卷並消除陰影…', 46);
      workCanvas = global.LayoutAnalyzer.tryPerspectiveFlatten(workCanvas);
      workCanvas = global.LayoutAnalyzer.deskewCanvas(workCanvas);
      const copy = document.createElement('canvas');
      copy.width = workCanvas.width;
      copy.height = workCanvas.height;
      copy.getContext('2d').drawImage(workCanvas, 0, 0);
      workCanvas = global.LayoutAnalyzer.removeIlluminationShadows(copy);
    }

    // 判斷直書／橫書
    let isVerticalLayout = direction === 'vertical';
    if (direction === 'auto' && global.LayoutAnalyzer) {
      const layout = global.LayoutAnalyzer.detectTextOrientation(workCanvas);
      if (layout.orientation === 'vertical' && layout.confidence >= 0.08) {
        isVerticalLayout = true;
      }
    }

    // 若為直書排版，先做直欄切分與注音副欄過濾，重排成橫向字行送入 rec
    if (isVerticalLayout && global.LayoutAnalyzer) {
      const repacked = global.LayoutAnalyzer.buildVerticalRepackedCanvas(workCanvas, {
        highRes: true,
        filterZhuyin: useEnhance
      });
      if (repacked.success && repacked.columnCount > 0) {
        if (onProgress) onProgress(`正在辨識直書 ${repacked.columnCount} 欄…`, 65);
        const recH = 48;
        const { padding, targetCell, lineGap } = repacked.rowMeta || { padding: 36, targetCell: 50, lineGap: 32 };
        const vLines = [];

        for (let colIdx = 0; colIdx < repacked.columnCount; colIdx++) {
          const sy = Math.max(0, padding + colIdx * (targetCell + lineGap) - 6);
          const sh = Math.min(repacked.canvas.height - sy, targetCell + 12);
          const sw = repacked.canvas.width;

          const targetW = Math.max(32, Math.min(1600, Math.ceil(((sw / sh) * recH) / 8) * 8));
          const recCanvas = document.createElement('canvas');
          recCanvas.width = targetW;
          recCanvas.height = recH;
          const rCtx = recCanvas.getContext('2d');
          rCtx.fillStyle = '#ffffff';
          rCtx.fillRect(0, 0, targetW, recH);
          const drawW = Math.min(targetW, Math.round((sw / sh) * recH));
          rCtx.drawImage(repacked.canvas, 0, sy, sw, sh, 0, 0, drawW, recH);

          const recInput = canvasToTensorData(recCanvas, [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]);
          const recTensor = new global.ort.Tensor('float32', recInput, [1, 3, recH, targetW]);
          const recFeeds = {};
          recFeeds[recSession.inputNames[0]] = recTensor;
          const recOut = await recSession.run(recFeeds);
          const recResult = recOut[recSession.outputNames[0]];

          const [, T, C] = recResult.dims;
          const { chars } = decodeCTC(recResult.data, T, C, useEnhance);
          if (chars.length === 0) continue;

          const colRect = repacked.columnRects[colIdx] || { x: 0.1, y: 0.1, w: 0.1, h: 0.8 };
          const cleanChars = chars.map((c) => ({ ch: c.ch, conf: c.conf }));
          const wordBoxes = cleanChars.map((_, cIdx) => ({
            startChar: cIdx,
            endChar: cIdx + 1,
            bbox: {
              x: colRect.x,
              y: colRect.y + (cIdx / cleanChars.length) * colRect.h,
              w: colRect.w,
              h: colRect.h / cleanChars.length
            }
          }));
          const text = cleanChars.map((c) => c.ch).join('');
          const avgConf = Math.round(cleanChars.reduce((s, c) => s + c.conf, 0) / cleanChars.length);
          vLines.push({ text, chars: cleanChars, wordBoxes, confidence: avgConf, bbox: colRect });
        }

        if (vLines.length > 0) {
          return { lines: vLines, orientation: 'vertical' };
        }
      }
    }

    if (onProgress) onProgress('正在定位中文字元尺度與文字框…', 55);

    // 1. 根據圖中「四邊形方塊字」中位數大小動態決定 det 畫布解析度（解決近拍太大／遠拍太小問題！）
    let detScale = 960 / Math.max(workCanvas.width, workCanvas.height);
    if (global.LayoutAnalyzer) {
      const { medianCharPx } = global.LayoutAnalyzer.estimateCharGridScale(workCanvas);
      // 讓進入 det 的中文字高度落在最佳 34px 甜蜜點
      detScale = 34 / Math.max(8, medianCharPx);
    }

    const maxSide = Math.max(workCanvas.width, workCanvas.height);
    if (maxSide * detScale > 1792) detScale = 1792 / maxSide;
    if (maxSide * detScale < 384) detScale = Math.min(2.5, 384 / maxSide);

    const detW = Math.max(32, Math.round((workCanvas.width * detScale) / 32) * 32);
    const detH = Math.max(32, Math.round((workCanvas.height * detScale) / 32) * 32);

    const detCanvas = document.createElement('canvas');
    detCanvas.width = detW;
    detCanvas.height = detH;
    const detCtx = detCanvas.getContext('2d');
    detCtx.fillStyle = '#ffffff';
    detCtx.fillRect(0, 0, detW, detH);
    detCtx.imageSmoothingEnabled = true;
    detCtx.imageSmoothingQuality = 'high';
    detCtx.drawImage(workCanvas, 0, 0, detW, detH);

    const detInput = canvasToTensorData(detCanvas, [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]);
    const detTensor = new global.ort.Tensor('float32', detInput, [1, 3, detH, detW]);
    const detFeeds = {};
    detFeeds[detSession.inputNames[0]] = detTensor;
    const detOut = await detSession.run(detFeeds);
    const detResult = detOut[detSession.outputNames[0]];

    let rawBoxes = extractBoxesFromDetMap(detResult.data, detW, detH, {
      thresh: cfg.detThresh,
      boxThresh: cfg.boxThresh,
      unclipRatio: cfg.unclipRatio
    });

    if (rawBoxes.length === 0) {
      return { lines: [], orientation: direction === 'vertical' ? 'vertical' : 'horizontal' };
    }

    const isVertical = isVerticalLayout || (direction === 'auto' && rawBoxes.filter((b) => b.h > b.w * 1.4).length > rawBoxes.length * 0.55);

    // 過濾小尺寸注音框並依多欄／直橫書版面排序
    if (useEnhance) {
      rawBoxes = filterRubyZhuyinBoxes(rawBoxes, isVertical);
    }
    rawBoxes = sortBoxesByLayout(rawBoxes, isVertical, detW);

    if (onProgress) onProgress(`正在辨識 ${rawBoxes.length} 個文字區塊…`, 68);

    let lines = [];
    const recH = 48;

    for (let i = 0; i < rawBoxes.length; i++) {
      const box = rawBoxes[i];
      if (onProgress && i % 3 === 0) {
        const pct = Math.min(96, Math.round(68 + ((i + 1) / rawBoxes.length) * 28));
        onProgress(`模型辨識中 (${i + 1}/${rawBoxes.length})…`, pct);
      }

      const sx = (box.x0 / detW) * workCanvas.width;
      const sy = (box.y0 / detH) * workCanvas.height;
      const sw = (box.w / detW) * workCanvas.width;
      const sh = (box.h / detH) * workCanvas.height;

      const isBoxVert = isVertical && sh > sw * 1.3;
      let targetW = Math.max(24, Math.round((isBoxVert ? (sh / sw) : (sw / sh)) * recH));
      targetW = Math.min(1920, Math.ceil((targetW + 12) / 8) * 8);

      const recCanvas = document.createElement('canvas');
      recCanvas.width = targetW;
      recCanvas.height = recH;
      const rCtx = recCanvas.getContext('2d');
      rCtx.fillStyle = '#ffffff';
      rCtx.fillRect(0, 0, targetW, recH);
      rCtx.imageSmoothingEnabled = true;
      rCtx.imageSmoothingQuality = 'high';

      if (isBoxVert) {
        rCtx.save();
        rCtx.translate(0, recH);
        rCtx.rotate(-Math.PI / 2);
        rCtx.drawImage(workCanvas, sx, sy, sw, sh, 0, 0, recH, Math.round((sh / sw) * recH));
        rCtx.restore();
      } else {
        const drawW = Math.min(targetW - 4, Math.max(8, Math.round((sw / sh) * recH)));
        rCtx.drawImage(workCanvas, sx, sy, sw, sh, 2, 0, drawW, recH);
      }

      const recInput = canvasToTensorData(recCanvas, [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]);
      const recTensor = new global.ort.Tensor('float32', recInput, [1, 3, recH, targetW]);
      const recFeeds = {};
      recFeeds[recSession.inputNames[0]] = recTensor;
      const recOut = await recSession.run(recFeeds);
      const recResult = recOut[recSession.outputNames[0]];

      const [, T, C] = recResult.dims;
      const { chars, totalSteps } = decodeCTC(recResult.data, T, C, useEnhance);
      if (chars.length === 0) continue;

      const normBox = {
        x: box.x0 / detW,
        y: box.y0 / detH,
        w: box.w / detW,
        h: box.h / detH
      };

      const wordBoxes = [];
      const cleanChars = [];
      for (let cIdx = 0; cIdx < chars.length; cIdx++) {
        const chObj = chars[cIdx];
        const ratioStart = chObj.tStart / Math.max(1, totalSteps);
        const ratioEnd = Math.min(1, (chObj.tEnd + 1) / Math.max(1, totalSteps));
        const charW = Math.max(0.008, (ratioEnd - ratioStart) * normBox.w);

        const cBox = isBoxVert
          ? { x: normBox.x, y: normBox.y + ratioStart * normBox.h, w: normBox.w, h: Math.max(0.008, (ratioEnd - ratioStart) * normBox.h) }
          : { x: normBox.x + ratioStart * normBox.w, y: normBox.y, w: charW, h: normBox.h };

        cleanChars.push({ ch: chObj.ch, conf: chObj.conf });
        wordBoxes.push({
          startChar: cIdx,
          endChar: cIdx + 1,
          bbox: cBox
        });
      }

      const text = cleanChars.map((c) => c.ch).join('');
      const avgConf = Math.round(cleanChars.reduce((s, c) => s + c.conf, 0) / cleanChars.length);

      lines.push({
        text,
        chars: cleanChars,
        wordBoxes,
        confidence: avgConf,
        bbox: normBox
      });
    }

    if (!isVertical && useEnhance) {
      lines = reconstructMathFractions(lines, workCanvas);
    }

    return {
      lines,
      orientation: isVertical ? 'vertical' : 'horizontal'
    };
  }

  global.PaddleOcrEngine = {
    recognize
  };
})(window);
