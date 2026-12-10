/**
 * OcrEngine
 * 100% 離線 Tesseract.js 5.1.1 辨識引擎：
 * - 專注繁體中文與英數選項，提供 3 款精選模型
 * - 擷取逐字信心水準與「以詞為單位」的圖片座標 (wordBoxes)，支援螢光筆高亮與極細辨識框
 * - 自動合併相鄰作業題目行（無換行）
 */
(function (global) {
  'use strict';

  let activeWorker = null;
  let activeLang = null;

  function resolveAssetUrl(relativePath) {
    return new URL(relativePath, global.location.href).href;
  }

  function countCjkChars(text) {
    const matches = (text || '').match(/[\u4e00-\u9fff\u3400-\u4dbf]/g);
    return matches ? matches.length : 0;
  }

  function cleanChineseText(rawText) {
    if (!rawText) return '';

    let text = rawText
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/\u3000/g, ' ');

    const cjk = '[\\u4e00-\\u9fff\\u3400-\\u4dbf\\uf900-\\ufaff\\u3001-\\u303f\\uff00-\\uffef]';
    const reBetweenCjk = new RegExp(`(${cjk})[ \\t]+(?=${cjk})`, 'g');
    text = text.replace(reBetweenCjk, '$1').replace(reBetweenCjk, '$1');

    text = text
      .replace(/([\u4e00-\u9fff\u3400-\u4dbf])\s*,/g, '$1，')
      .replace(/([\u4e00-\u9fff\u3400-\u4dbf])\s*!/g, '$1！')
      .replace(/([\u4e00-\u9fff\u3400-\u4dbf])\s*\?/g, '$1？')
      .replace(/([\u4e00-\u9fff\u3400-\u4dbf])\s*;/g, '$1；')
      .replace(/([\u4e00-\u9fff\u3400-\u4dbf])\s*:/g, '$1：');

    return text
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .join('\n')
      .trim();
  }

  function isCjkOrCjkPunct(ch) {
    return /[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff\u3001-\u303f\uff00-\uffef]/.test(ch);
  }

  function isQuestionStart(lineText) {
    return /^(?:\d+[.、)）]|[(（]\d+[)）]|[一二三四五六七八九十]+[、.．]|[①②③④⑤⑥⑦⑧⑨⑩])/.test(lineText.trim());
  }

  /**
   * 清理單行字元陣列並同步更新每個詞在字串中的 [startChar, endChar) 索引
   */
  function normalizeLineCharsAndWords(rawChars, rawWords) {
    if (!rawChars || rawChars.length === 0) {
      return { chars: [], wordBoxes: [] };
    }

    const punctMap = { ',': '，', '!': '！', '?': '？', ';': '；', ':': '：' };
    const indexMap = new Int32Array(rawChars.length).fill(-1);
    const cleaned = [];

    // 找出前後非空白範圍
    let startIdx = 0;
    while (startIdx < rawChars.length && /\s/.test(rawChars[startIdx].ch)) startIdx++;
    let endIdx = rawChars.length - 1;
    while (endIdx >= startIdx && /\s/.test(rawChars[endIdx].ch)) endIdx--;

    for (let i = startIdx; i <= endIdx; i++) {
      const item = {
        ch: rawChars[i].ch === '\u3000' ? ' ' : rawChars[i].ch,
        conf: rawChars[i].conf
      };

      if (item.ch === ' ' || item.ch === '\t') {
        const prev = cleaned[cleaned.length - 1];
        let next = null;
        for (let j = i + 1; j <= endIdx; j++) {
          if (rawChars[j].ch !== ' ' && rawChars[j].ch !== '\t') {
            next = rawChars[j];
            break;
          }
        }
        if (prev && next && (isCjkOrCjkPunct(prev.ch) || isCjkOrCjkPunct(next.ch))) {
          continue;
        }
        if (prev && next && punctMap[next.ch]) {
          continue;
        }
      }

      if (punctMap[item.ch] && cleaned.length > 0 && /[\u4e00-\u9fff\u3400-\u4dbf]/.test(cleaned[cleaned.length - 1].ch)) {
        item.ch = punctMap[item.ch];
      }

      indexMap[i] = cleaned.length;
      cleaned.push(item);
    }

    const wordBoxes = [];
    for (const wb of rawWords) {
      let minNew = Infinity;
      let maxNew = -1;
      for (let k = wb.rawStart; k < wb.rawEnd; k++) {
        const mapped = indexMap[k];
        if (mapped !== -1) {
          if (mapped < minNew) minNew = mapped;
          if (mapped > maxNew) maxNew = mapped;
        }
      }
      if (maxNew >= minNew) {
        wordBoxes.push({
          startChar: minNew,
          endChar: maxNew + 1,
          bbox: wb.bbox
        });
      }
    }

    return { chars: cleaned, wordBoxes };
  }

  /**
   * 從 Tesseract line 擷取逐字信心度與以「詞」為單位的邊界框
   */
  function extractCharsAndWordsFromLine(line, canvasW, canvasH) {
    const words = Array.isArray(line.words) ? line.words : [];
    const rawChars = [];
    const rawWords = [];

    if (words.length > 0) {
      words.forEach((w, wIdx) => {
        if (wIdx > 0) {
          rawChars.push({ ch: ' ', conf: 95 });
        }
        const rawStart = rawChars.length;
        const symbols = Array.isArray(w.symbols) && w.symbols.length > 0 ? w.symbols : null;
        if (symbols) {
          for (const sym of symbols) {
            const symText = sym.text || '';
            const symConf = typeof sym.confidence === 'number' ? Math.round(sym.confidence) : Math.round(w.confidence || 75);
            for (const ch of Array.from(symText)) {
              rawChars.push({ ch, conf: symConf });
            }
          }
        } else {
          const wt = w.text || '';
          const wConf = typeof w.confidence === 'number' ? Math.round(w.confidence) : Math.round(line.confidence || 75);
          for (const ch of Array.from(wt)) {
            rawChars.push({ ch, conf: wConf });
          }
        }
        const rawEnd = rawChars.length;

        if (rawEnd > rawStart && w.bbox) {
          rawWords.push({
            rawStart,
            rawEnd,
            bbox: {
              x: Math.max(0, w.bbox.x0 / canvasW),
              y: Math.max(0, w.bbox.y0 / canvasH),
              w: Math.min(1, Math.max(0.005, (w.bbox.x1 - w.bbox.x0) / canvasW)),
              h: Math.min(1, Math.max(0.005, (w.bbox.y1 - w.bbox.y0) / canvasH))
            }
          });
        }
      });
    } else {
      const lt = (line.text || '').trim();
      const lConf = typeof line.confidence === 'number' ? Math.round(line.confidence) : 75;
      for (const ch of Array.from(lt)) {
        rawChars.push({ ch, conf: lConf });
      }
      if (line.bbox && rawChars.length > 0) {
        rawWords.push({
          rawStart: 0,
          rawEnd: rawChars.length,
          bbox: {
            x: Math.max(0, line.bbox.x0 / canvasW),
            y: Math.max(0, line.bbox.y0 / canvasH),
            w: Math.min(1, Math.max(0.005, (line.bbox.x1 - line.bbox.x0) / canvasW)),
            h: Math.min(1, Math.max(0.005, (line.bbox.y1 - line.bbox.y0) / canvasH))
          }
        });
      }
    }

    return normalizeLineCharsAndWords(rawChars, rawWords);
  }

  function extractLinesWithBoxes(data, canvasW, canvasH) {
    const blocks = data && data.blocks;
    if (!Array.isArray(blocks) || blocks.length === 0) {
      const fallback = cleanChineseText((data && data.text) || '');
      if (!fallback) return [];
      const fallbackConf = Math.round((data && data.confidence) || 75);
      return fallback.split('\n').map((t) => {
        const box = { x: 0.05, y: 0.05, w: 0.9, h: 0.9 };
        return {
          text: t,
          chars: Array.from(t).map((ch) => ({ ch, conf: fallbackConf })),
          wordBoxes: [{ startChar: 0, endChar: t.length, bbox: box }],
          confidence: fallbackConf,
          bbox: box
        };
      });
    }

    const lines = [];
    for (const block of blocks) {
      if (!block || !Array.isArray(block.paragraphs)) continue;
      for (const para of block.paragraphs) {
        if (!para || !Array.isArray(para.lines)) continue;
        for (const line of para.lines) {
          if (!line) continue;
          const { chars, wordBoxes } = extractCharsAndWordsFromLine(line, canvasW, canvasH);
          const lineStr = chars.map((c) => c.ch).join('').trim();
          if (!lineStr) continue;

          const b = line.bbox || { x0: 0, y0: 0, x1: canvasW, y1: canvasH };
          const normBox = {
            x: Math.max(0, b.x0 / canvasW),
            y: Math.max(0, b.y0 / canvasH),
            w: Math.min(1, Math.max(0.01, (b.x1 - b.x0) / canvasW)),
            h: Math.min(1, Math.max(0.01, (b.y1 - b.y0) / canvasH))
          };
          lines.push({
            text: lineStr,
            chars,
            wordBoxes,
            confidence: typeof line.confidence === 'number' ? line.confidence : 75,
            bbox: normBox
          });
        }
      }
    }

    return lines;
  }

  /**
   * 作業題目智慧合併：保留輸入的多欄閱讀順序（不重新按全頁 y 硬排以免打亂左右兩欄！），
   * 將同一欄內相鄰距離較近的兩行文字合併為同一題
   */
  function mergeAdjacentQuestionLines(lines, preserveOrder = false) {
    if (!lines.length) return [];
    if (lines.length === 1) {
      return [{
        text: lines[0].text,
        rawChars: lines[0].chars,
        wordBoxes: lines[0].wordBoxes,
        bboxes: [lines[0].bbox]
      }];
    }

    const sorted = preserveOrder ? lines.slice() : lines.slice().sort((a, b) => a.bbox.y - b.bbox.y);
    const heights = sorted.map((l) => l.bbox.h).sort((a, b) => a - b);
    const medianH = heights[Math.floor(heights.length / 2)] || 0.04;

    const merged = [{
      rawChars: sorted[0].chars.slice(),
      wordBoxes: sorted[0].wordBoxes.map((w) => ({ ...w })),
      bboxes: [sorted[0].bbox],
      lastBox: sorted[0].bbox
    }];

    for (let i = 1; i < sorted.length; i++) {
      const curr = sorted[i];
      const prevGroup = merged[merged.length - 1];
      const prevBox = prevGroup.lastBox;

      const vGap = curr.bbox.y - (prevBox.y + prevBox.h);
      const horizOverlap = Math.min(prevBox.x + prevBox.w, curr.bbox.x + curr.bbox.w) - Math.max(prevBox.x, curr.bbox.x);
      const hasOverlap = horizOverlap > Math.min(prevBox.w, curr.bbox.w) * 0.15;

      const shouldMerge = !isQuestionStart(curr.text) && hasOverlap && vGap >= -medianH * 0.35 && vGap <= medianH * 0.95;

      if (shouldMerge) {
        const lastCh = prevGroup.rawChars.length ? prevGroup.rawChars[prevGroup.rawChars.length - 1].ch : '';
        const firstCh = curr.chars.length ? curr.chars[0].ch : '';
        const needSpace = /[A-Za-z0-9]/.test(lastCh) && /[A-Za-z0-9]/.test(firstCh);

        if (needSpace) {
          prevGroup.rawChars.push({ ch: ' ', conf: 95 });
        }
        const offset = prevGroup.rawChars.length;
        prevGroup.rawChars.push(...curr.chars);
        curr.wordBoxes.forEach((wb) => {
          prevGroup.wordBoxes.push({
            startChar: wb.startChar + offset,
            endChar: wb.endChar + offset,
            bbox: wb.bbox
          });
        });
        prevGroup.bboxes.push(curr.bbox);
        prevGroup.lastBox = curr.bbox;
      } else {
        merged.push({
          rawChars: curr.chars.slice(),
          wordBoxes: curr.wordBoxes.map((w) => ({ ...w })),
          bboxes: [curr.bbox],
          lastBox: curr.bbox
        });
      }
    }

    return merged.map((g) => ({
      text: g.rawChars.map((c) => c.ch).join(''),
      rawChars: g.rawChars,
      wordBoxes: g.wordBoxes,
      bboxes: g.bboxes
    }));
  }

  async function getWorker(tessLang, onProgress) {
    if (activeWorker && activeLang === tessLang) {
      return activeWorker;
    }

    if (activeWorker) {
      try {
        await activeWorker.terminate();
      } catch (_) {}
      activeWorker = null;
      activeLang = null;
    }

    if (!global.Tesseract || typeof global.Tesseract.createWorker !== 'function') {
      throw new Error('離線辨識引擎尚未載入，請重新整理頁面。');
    }

    if (onProgress) onProgress('正在載入離線中文辨識模型…', 10);

    const worker = await global.Tesseract.createWorker(tessLang, 1, {
      workerPath: resolveAssetUrl('./vendor/tesseract/worker.min.js'),
      corePath: resolveAssetUrl('./vendor/tesseract'),
      langPath: resolveAssetUrl('./vendor/tessdata'),
      workerBlobURL: false,
      gzip: true,
      cacheMethod: 'write',
      logger: (m) => {
        if (!onProgress || !m) return;
        if (m.status === 'recognizing text') {
          const pct = Math.min(98, Math.round(25 + (m.progress || 0) * 73));
          onProgress('正在離線辨識文字…', pct);
        } else if (m.status === 'loading language traineddata') {
          onProgress('正在讀取離線字庫…', 18);
        }
      }
    });

    activeWorker = worker;
    activeLang = tessLang;
    return worker;
  }

  async function recognizeHorizontal(worker, sourceCanvas, { highRes = false, paperBoost = false, deskew = false, psm = '3' } = {}) {
    const cleanCanvas = global.LayoutAnalyzer.preprocessForOCR(sourceCanvas, { highRes, paperBoost, deskew });
    await worker.setParameters({
      tessedit_pageseg_mode: psm,
      preserve_interword_spaces: '0'
    });
    const res = await worker.recognize(cleanCanvas, {}, { blocks: true });
    const lines = extractLinesWithBoxes(res.data, cleanCanvas.width, cleanCanvas.height);
    const items = mergeAdjacentQuestionLines(lines);
    const text = items.map((it) => it.text).join('\n');

    return {
      text,
      items,
      confidence: res.data.confidence || 0,
      orientation: 'horizontal',
      method: paperBoost ? 'horizontal-paper' : 'horizontal-standard'
    };
  }

  async function recognizeVertical(worker, sourceCanvas, { highRes = false, paperBoost = false, deskew = false } = {}) {
    const working = deskew ? global.LayoutAnalyzer.deskewCanvas(sourceCanvas) : sourceCanvas;
    const repacked = global.LayoutAnalyzer.buildVerticalRepackedCanvas(working, { highRes });
    let bestResult = null;

    if (repacked.success && repacked.charCount >= 2) {
      await worker.setParameters({
        tessedit_pageseg_mode: '6',
        preserve_interword_spaces: '0'
      });
      const res = await worker.recognize(repacked.canvas, {}, { blocks: true });
      const lines = extractLinesWithBoxes(res.data, repacked.canvas.width, repacked.canvas.height);
      const items = lines.map((line, idx) => {
        const colBox = repacked.columnRects[idx] || line.bbox;
        return {
          text: line.text,
          rawChars: line.chars,
          wordBoxes: [{ startChar: 0, endChar: line.text.length, bbox: colBox }],
          bboxes: [colBox]
        };
      });
      const text = items.map((it) => it.text).join('\n');

      bestResult = {
        text,
        items,
        confidence: res.data.confidence || 0,
        orientation: 'vertical',
        method: 'vertical-repack',
        columnCount: repacked.columnCount
      };
    }

    if (!bestResult || bestResult.text.length < 2 || bestResult.confidence < 45) {
      const cleanCanvas = global.LayoutAnalyzer.preprocessForOCR(sourceCanvas, { highRes, paperBoost });
      await worker.setParameters({
        tessedit_pageseg_mode: '5',
        preserve_interword_spaces: '0'
      });
      const fallbackRes = await worker.recognize(cleanCanvas, {}, { blocks: true });
      const lines = extractLinesWithBoxes(fallbackRes.data, cleanCanvas.width, cleanCanvas.height);
      const items = lines.map((l) => ({
        text: l.text,
        rawChars: l.chars,
        wordBoxes: l.wordBoxes,
        bboxes: [l.bbox]
      }));
      const fallbackText = items.map((it) => it.text).join('\n');

      const fallbackScore = (fallbackRes.data.confidence || 0) + countCjkChars(fallbackText) * 2;
      const bestScore = bestResult ? bestResult.confidence + countCjkChars(bestResult.text) * 2 : -1;

      if (fallbackScore > bestScore && fallbackText.length > 0) {
        bestResult = {
          text: fallbackText,
          items,
          confidence: fallbackRes.data.confidence || 0,
          orientation: 'vertical',
          method: 'vertical-psm5'
        };
      }
    }

    return bestResult || {
      text: '',
      items: [],
      confidence: 0,
      orientation: 'vertical',
      method: 'vertical-empty'
    };
  }

  function remapBox(b, cropRect) {
    return {
      x: cropRect.x + b.x * cropRect.w,
      y: cropRect.y + b.y * cropRect.h,
      w: b.w * cropRect.w,
      h: b.h * cropRect.h
    };
  }

  function remapItemsToFullImage(items, cropRect) {
    if (!cropRect) return items;
    return items.map((item) => ({
      ...item,
      bboxes: (item.bboxes || []).map((b) => remapBox(b, cropRect)),
      wordBoxes: (item.wordBoxes || []).map((wb) => ({
        ...wb,
        bbox: remapBox(wb.bbox, cropRect)
      }))
    }));
  }

  function scoreResult(res) {
    return (res.confidence || 0) + Math.min(45, countCjkChars(res.text) * 1.5);
  }

  /**
   * 主辨識函式：支援 3 款 Tesseract 模型 + PaddleOCR (PP-OCRv4) 第 4 款離線模型
   */
  async function recognizeImage(sourceCanvas, options = {}) {
    const {
      direction = 'auto',
      model = 'rapidocr_v6_exam',
      examEnhance = true,
      curveTolerance = false,
      cropRect = null,
      onProgress = null
    } = options;

    if (model && model.startsWith('rapidocr')) {
      if (!global.PaddleOcrEngine) {
        throw new Error('RapidOCR 模組尚未載入');
      }
      const pRes = await global.PaddleOcrEngine.recognize(sourceCanvas, {
        variant: model,
        direction,
        examEnhance,
        curveTolerance,
        onProgress
      });
      const items = pRes.orientation === 'vertical'
        ? pRes.lines.map((l) => ({
            text: l.text,
            rawChars: l.chars,
            wordBoxes: l.wordBoxes,
            bboxes: [l.bbox]
          }))
        : mergeAdjacentQuestionLines(pRes.lines, true);

      const remapped = remapItemsToFullImage(items, cropRect);
      remapped.forEach((it) => {
        if (it.rawChars) {
          if (examEnhance) {
            it.rawChars = it.rawChars.filter((c) => !/[\u3100-\u312F\u31A0-\u31BF]/.test(c.ch));
          }
          if (global.S2T) {
            it.rawChars.forEach((c) => { c.ch = global.S2T.convertChar(c.ch); });
          }
          it.text = it.rawChars.map((c) => c.ch).join('');
        }
      });
      if (onProgress) onProgress('辨識完成！', 100);
      return {
        text: remapped.map((it) => it.text).join('\n'),
        items: remapped,
        confidence: pRes.lines.length ? Math.round(pRes.lines.reduce((s, l) => s + l.confidence, 0) / pRes.lines.length) : 0,
        orientation: pRes.orientation,
        method: model,
        autoDetected: direction === 'auto'
      };
    }

    const paperBoost = model === 'chi_tra_paper' || examEnhance;
    const deskew = model === 'chi_tra_paper' || examEnhance || curveTolerance;
    const highRes = model === 'chi_tra_paper' || model === 'chi_tra+eng';
    const psm = model === 'chi_tra_paper' ? '6' : '3';
    const tessLang = model === 'chi_tra_paper' ? 'chi_tra+eng' : model;
    const ocrInputCanvas = (curveTolerance && global.LayoutAnalyzer && global.LayoutAnalyzer.dewarpCurvedCanvas)
      ? global.LayoutAnalyzer.dewarpCurvedCanvas(global.LayoutAnalyzer.deskewCanvas(sourceCanvas, 20))
      : sourceCanvas;

    if (onProgress) onProgress('正在分析圖片版面（直書／橫書）…', 5);

    let chosenDirection = direction;
    let layoutInfo = null;

    if (direction === 'auto') {
      layoutInfo = global.LayoutAnalyzer.detectTextOrientation(ocrInputCanvas);
      chosenDirection = layoutInfo.orientation;
    }

    const worker = await getWorker(tessLang, onProgress);

    let result;
    if (direction === 'horizontal') {
      result = await recognizeHorizontal(worker, ocrInputCanvas, { highRes, paperBoost, deskew, psm });
    } else if (direction === 'vertical') {
      result = await recognizeVertical(worker, ocrInputCanvas, { highRes, paperBoost, deskew });
    } else {
      if (layoutInfo && layoutInfo.confidence >= 0.35) {
        result = chosenDirection === 'vertical'
          ? await recognizeVertical(worker, ocrInputCanvas, { highRes, paperBoost, deskew })
          : await recognizeHorizontal(worker, ocrInputCanvas, { highRes, paperBoost, deskew, psm });
      } else {
        if (onProgress) onProgress('正在交叉比對橫書與直書辨識結果…', 30);
        const hRes = await recognizeHorizontal(worker, ocrInputCanvas, { highRes, paperBoost, deskew, psm });
        const vRes = await recognizeVertical(worker, ocrInputCanvas, { highRes, paperBoost, deskew });
        result = scoreResult(vRes) > scoreResult(hRes) + 4 ? vRes : hRes;
      }
    }

    result.items = remapItemsToFullImage(result.items || [], cropRect);
    if (global.S2T) {
      result.items.forEach((it) => {
        if (it.rawChars) {
          it.rawChars.forEach((c) => { c.ch = global.S2T.convertChar(c.ch); });
          it.text = it.rawChars.map((c) => c.ch).join('');
        }
      });
      result.text = result.items.map((it) => it.text).join('\n');
    }

    if (onProgress) onProgress('辨識完成！', 100);

    return {
      ...result,
      autoDetected: direction === 'auto',
      layoutInfo
    };
  }

  global.OcrEngine = {
    recognizeImage,
    cleanChineseText
  };
})(window);
