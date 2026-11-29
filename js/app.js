/**
 * 明讀筆記 — 主介面控制程式
 * 上方精簡控制列 + 下方左圖右筆記雙欄（詞級極細辨識框、螢光筆高亮、圖片縮放、信心度與自動訂正）
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'mingdu_prefs_v5';

  const els = {
    offlineBadge: document.getElementById('offline-badge'),
    offlineBadgeText: document.getElementById('offline-badge-text'),
    btnFontDown: document.getElementById('btn-font-down'),
    btnFontUp: document.getElementById('btn-font-up'),
    btnFullscreenFocus: document.getElementById('btn-fullscreen-focus'),

    btnSampleExam: document.getElementById('btn-sample-exam'),
    btnSampleHoriz: document.getElementById('btn-sample-horiz'),
    btnSampleVert: document.getElementById('btn-sample-vert'),
    inputCamera: document.getElementById('input-camera'),
    inputFile: document.getElementById('input-file'),
    btnCamera: document.getElementById('btn-camera'),
    btnGallery: document.getElementById('btn-gallery'),

    selectLang: document.getElementById('select-lang'),
    directionControl: document.getElementById('direction-control'),
    chkExamEnhance: document.getElementById('chk-exam-enhance'),
    chkAutocorrect: document.getElementById('chk-autocorrect'),
    btnScan: document.getElementById('btn-scan'),
    btnScanLabel: document.getElementById('btn-scan-label'),
    ocrProgressBox: document.getElementById('ocr-progress-box'),
    ocrProgressText: document.getElementById('ocr-progress-text'),
    ocrProgressPct: document.getElementById('ocr-progress-pct'),
    ocrProgressBar: document.getElementById('ocr-progress-bar'),

    detectedBadge: document.getElementById('detected-badge'),
    btnPrev: document.getElementById('btn-prev'),
    btnPlayPause: document.getElementById('btn-play-pause'),
    iconPlay: document.getElementById('icon-play'),
    iconPause: document.getElementById('icon-pause'),
    btnNext: document.getElementById('btn-next'),
    btnStop: document.getElementById('btn-stop'),
    speedSlider: document.getElementById('speed-slider'),
    speedValue: document.getElementById('speed-value'),
    speedPresets: document.querySelectorAll('.preset-btn'),
    selectVoice: document.getElementById('select-voice'),

    photoCard: document.getElementById('photo-card'),
    btnPhotoFullscreen: document.getElementById('btn-photo-fullscreen'),
    photoBtnPrev: document.getElementById('photo-btn-prev'),
    photoBtnPlayPause: document.getElementById('photo-btn-play-pause'),
    photoIconPlay: document.getElementById('photo-icon-play'),
    photoIconPause: document.getElementById('photo-icon-pause'),
    photoBtnNext: document.getElementById('photo-btn-next'),
    photoBtnStop: document.getElementById('photo-btn-stop'),
    photoTtsStatus: document.getElementById('photo-tts-status'),

    imageToolbar: document.getElementById('image-toolbar'),
    chkShowBoxes: document.getElementById('chk-show-boxes'),
    highlightAlphaSlider: document.getElementById('highlight-alpha-slider'),
    highlightAlphaVal: document.getElementById('highlight-alpha-val'),
    btnZoomOut: document.getElementById('btn-zoom-out'),
    zoomLabel: document.getElementById('zoom-label'),
    btnZoomIn: document.getElementById('btn-zoom-in'),
    btnZoomReset: document.getElementById('btn-zoom-reset'),
    btnRotateLeft: document.getElementById('btn-rotate-left'),
    btnRotateRight: document.getElementById('btn-rotate-right'),
    btnClearCrop: document.getElementById('btn-clear-crop'),
    btnClearImage: document.getElementById('btn-clear-image'),

    dropZone: document.getElementById('drop-zone'),
    previewEmpty: document.getElementById('preview-empty'),
    previewWrap: document.getElementById('preview-wrap'),
    zoomViewport: document.getElementById('zoom-viewport'),
    canvasStage: document.getElementById('canvas-stage'),
    previewCanvas: document.getElementById('preview-canvas'),
    overlayCanvas: document.getElementById('overlay-canvas'),
    cropBox: document.getElementById('crop-box'),

    spotlightCounter: document.getElementById('spotlight-counter'),
    spotlightText: document.getElementById('spotlight-text'),
    charCount: document.getElementById('char-count'),
    btnToggleEdit: document.getElementById('btn-toggle-edit'),
    btnCopy: document.getElementById('btn-copy'),
    sentenceList: document.getElementById('sentence-list'),
    editContainer: document.getElementById('edit-container'),
    editTextarea: document.getElementById('edit-textarea'),
    btnSaveEdit: document.getElementById('btn-save-edit'),
    btnCancelEdit: document.getElementById('btn-cancel-edit'),

    focusModal: document.getElementById('focus-modal'),
    focusCounter: document.getElementById('focus-counter'),
    focusText: document.getElementById('focus-text'),
    btnCloseFocus: document.getElementById('btn-close-focus'),
    focusPrev: document.getElementById('focus-prev'),
    focusPlayPause: document.getElementById('focus-play-pause'),
    focusIconPlay: document.getElementById('focus-icon-play'),
    focusIconPause: document.getElementById('focus-icon-pause'),
    focusNext: document.getElementById('focus-next'),
    focusSpeedDown: document.getElementById('focus-speed-down'),
    focusSpeedLabel: document.getElementById('focus-speed-label'),
    focusSpeedUp: document.getElementById('focus-speed-up'),
    focusFontDown: document.getElementById('focus-font-down'),
    focusFontUp: document.getElementById('focus-font-up'),

    cameraModal: document.getElementById('camera-modal'),
    cameraVideo: document.getElementById('camera-video'),
    cameraGrid: document.getElementById('camera-grid'),
    btnCameraGrid: document.getElementById('btn-camera-grid'),
    btnCameraNative: document.getElementById('btn-camera-native'),
    btnCameraClose: document.getElementById('btn-camera-close'),
    btnCameraCapture: document.getElementById('btn-camera-capture'),

    toast: document.getElementById('toast')
  };

  const state = {
    sourceImage: null,      // HTMLImageElement or HTMLCanvasElement
    rotation: 0,            // 0, 90, 180, 270
    zoom: 1.0,              // 0.5 ~ 3.0
    baseDisplayWidth: 560,
    cropRect: null,         // { x, y, w, h } 0~1 正規化座標
    direction: 'auto',      // 'auto' | 'horizontal' | 'vertical'
    examEnhance: true,
    autocorrect: true,
    showBoxes: true,
    highlightAlpha: 0.5,
    isScanning: false,
    rawItems: [],           // [{ rawChars, wordBoxes, bboxes }]
    fullText: '',
    sentences: [],
    sentenceChars: [],
    sentenceBBoxes: [],     // 行級座標（用於點擊跳轉）
    sentenceWordBoxes: [],  // 詞級座標（用於極細框與螢光筆高亮）
    activeHighlight: { sentenceIndex: 0, charStart: 0, charLength: 0 },
    fontScale: 1.0,
    rate: 1.0
  };

  let toastTimer = null;

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.add('hidden');
    }, 2400);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ========================================================================
     偏好設定
     ======================================================================== */
  function loadPrefs() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (typeof saved.fontScale === 'number') state.fontScale = saved.fontScale;
      if (typeof saved.rate === 'number') state.rate = saved.rate;
      if (typeof saved.examEnhance === 'boolean') state.examEnhance = saved.examEnhance;
      if (typeof saved.autocorrect === 'boolean') state.autocorrect = saved.autocorrect;
      if (typeof saved.showBoxes === 'boolean') state.showBoxes = saved.showBoxes;
      if (typeof saved.highlightAlpha === 'number') state.highlightAlpha = saved.highlightAlpha;
      if (typeof saved.model === 'string') {
        const hasOption = Array.from(els.selectLang.options).some((o) => o.value === saved.model);
        if (hasOption) els.selectLang.value = saved.model;
      }
    } catch (_) {}

    if (els.chkExamEnhance) els.chkExamEnhance.checked = state.examEnhance;
    els.chkAutocorrect.checked = state.autocorrect;
    els.chkShowBoxes.checked = state.showBoxes;
    if (els.highlightAlphaSlider) {
      els.highlightAlphaSlider.value = String(state.highlightAlpha);
      els.highlightAlphaVal.textContent = `${Math.round(state.highlightAlpha * 100)}%`;
    }
    applyFontScale();
    applyRateUI(state.rate);
  }

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        fontScale: state.fontScale,
        rate: state.rate,
        examEnhance: state.examEnhance,
        autocorrect: state.autocorrect,
        showBoxes: state.showBoxes,
        highlightAlpha: state.highlightAlpha,
        model: els.selectLang.value
      }));
    } catch (_) {}
  }

  function applyFontScale() {
    const s = Math.max(0.75, Math.min(1.8, state.fontScale));
    state.fontScale = Math.round(s * 100) / 100;
    document.documentElement.style.setProperty('--reader-font-size', `${(1.16 * state.fontScale).toFixed(2)}rem`);
    document.documentElement.style.setProperty('--spotlight-font-size', `${(1.65 * state.fontScale).toFixed(2)}rem`);
    document.documentElement.style.setProperty('--focus-font-size', `${(2.6 * state.fontScale).toFixed(2)}rem`);
  }

  function applyRateUI(rate) {
    const fixed = Number(rate).toFixed(1);
    state.rate = Number(fixed);
    els.speedSlider.value = fixed;
    els.speedValue.textContent = `${fixed}x`;
    els.focusSpeedLabel.textContent = `${fixed}x`;
    els.speedPresets.forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.rate) === state.rate);
    });
  }

  function updatePlayButtonIcons(isPlaying, isPaused) {
    const showPause = isPlaying && !isPaused;
    els.iconPlay.classList.toggle('hidden', showPause);
    els.iconPause.classList.toggle('hidden', !showPause);
    els.focusIconPlay.classList.toggle('hidden', showPause);
    els.focusIconPause.classList.toggle('hidden', !showPause);
    els.photoIconPlay.classList.toggle('hidden', showPause);
    els.photoIconPause.classList.toggle('hidden', !showPause);
    els.btnPlayPause.setAttribute('aria-label', showPause ? '暫停朗讀' : '開始朗讀');
    els.photoBtnPlayPause.setAttribute('aria-label', showPause ? '暫停朗讀' : '開始朗讀');
  }

  /* ========================================================================
     TTS 引擎初始化
     ======================================================================== */
  const tts = new window.TtsEngine({
    onVoicesChanged: (voices, selectedURI) => {
      els.selectVoice.innerHTML = '';
      if (!voices.length) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = '系統預設中文語音';
        els.selectVoice.appendChild(opt);
        return;
      }
      voices.forEach((v) => {
        const opt = document.createElement('option');
        opt.value = v.voiceURI;
        const localTag = v.localService ? '離線' : '線上';
        opt.textContent = `${v.name} (${localTag})`;
        if (v.voiceURI === selectedURI) opt.selected = true;
        els.selectVoice.appendChild(opt);
      });
    },

    onStateChange: ({ isPlaying, isPaused, currentIndex, total }) => {
      const hasText = total > 0;
      els.btnPlayPause.disabled = !hasText;
      els.btnPrev.disabled = !hasText || currentIndex <= 0;
      els.btnNext.disabled = !hasText || currentIndex >= total - 1;
      els.btnStop.disabled = !isPlaying && !isPaused;

      els.photoBtnPlayPause.disabled = els.btnPlayPause.disabled;
      els.photoBtnPrev.disabled = els.btnPrev.disabled;
      els.photoBtnNext.disabled = els.btnNext.disabled;
      els.photoBtnStop.disabled = els.btnStop.disabled;

      updatePlayButtonIcons(isPlaying, isPaused);

      els.focusPrev.disabled = els.btnPrev.disabled;
      els.focusNext.disabled = els.btnNext.disabled;

      updateCounter(currentIndex, total);
      renderHighlightedState(currentIndex, state.activeHighlight.charStart, state.activeHighlight.charLength, isPlaying);
    },

    onProgress: ({ sentenceIndex, charStart, charLength }) => {
      state.activeHighlight = { sentenceIndex, charStart, charLength };
      renderHighlightedState(sentenceIndex, charStart, charLength, true);
    },

    onComplete: () => {
      showToast('朗讀完畢');
    },

    onError: (msg) => {
      showToast(msg);
    }
  });

  function updateCounter(index, total) {
    const displayIdx = total > 0 ? Math.min(total, index + 1) : 0;
    els.spotlightCounter.textContent = `${displayIdx} / ${total}`;
    els.focusCounter.textContent = `${displayIdx} / ${total}`;
    els.photoTtsStatus.textContent = `${displayIdx} / ${total}`;
  }

  /* ========================================================================
     逐字信心度（紅字）＋ 自動訂正（橘字）＋ 詞級極細框與螢光筆高亮
     ======================================================================== */
  function renderCharSpan(c) {
    const ch = escapeHtml(c.ch);
    if (c.status === 'corrected') {
      return `<span class="char-corrected" title="原「${escapeHtml(c.orig || c.ch)}」（${c.conf}%）→「${ch}」">${ch}</span>`;
    }
    if (c.status === 'low-conf') {
      return `<span class="char-low-conf" title="信心度 ${c.conf}%">${ch}</span>`;
    }
    if (typeof c.conf === 'number') {
      return `<span title="信心度 ${c.conf}%">${ch}</span>`;
    }
    return ch;
  }

  function buildRichSentenceHtml(chars, sentenceText, charStart, charLength, isPlaying, activeClass) {
    const charList = Array.isArray(chars) && chars.length === sentenceText.length
      ? chars
      : Array.from(sentenceText).map((ch) => ({ ch, conf: 90, status: 'normal' }));

    if (!isPlaying || charLength <= 0) {
      return charList.map(renderCharSpan).join('');
    }

    const start = Math.max(0, Math.min(charList.length, charStart));
    const end = Math.max(start, Math.min(charList.length, start + charLength));

    const before = charList.slice(0, start).map(renderCharSpan).join('');
    const active = charList.slice(start, end).map(renderCharSpan).join('');
    const after = charList.slice(end).map(renderCharSpan).join('');

    return `<span class="spoken-past">${before}</span><mark class="${activeClass}">${active}</mark>${after}`;
  }

  /**
   * 繪製圖片疊加層：
   * 1. 若勾選「顯示辨識框」，以極細線條繪製「以詞為單位」的邊界框
   * 2. 朗讀到該詞時，用「螢光筆效果」將那個詞亮起來
   */
  function renderPhotoOverlay(activeSentenceIdx, charStart, charLength, isPlaying) {
    const canvas = els.overlayCanvas;
    if (!canvas || !state.sourceImage) return;
    const w = els.previewCanvas.width;
    const h = els.previewCanvas.height;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    if (!state.sentenceWordBoxes.length) return;

    // 依顯示縮放比例計算極細線寬（約 1px）
    const displayScale = w / Math.max(1, els.previewCanvas.clientWidth || w);
    const ultraThin = Math.max(0.8, displayScale * 0.9);

    // 1. 顯示以「詞」為單位的極細辨識框，並對低信心文字套用橘色螢光筆底色
    state.sentenceWordBoxes.forEach((wBoxes, sIdx) => {
      const sChars = state.sentenceChars[sIdx] || [];
      (wBoxes || []).forEach((wb) => {
        const b = wb.bbox;
        const wordSlice = sChars.slice(wb.startChar, wb.endChar);
        const isLowConfWord = wordSlice.some((c) => c.status === 'low-conf');

        if (isLowConfWord) {
          ctx.fillStyle = `rgba(255, 136, 0, ${(state.highlightAlpha * 0.55).toFixed(2)})`;
          ctx.fillRect(b.x * w, b.y * h, b.w * w, b.h * h);
        }
        if (state.showBoxes) {
          ctx.strokeStyle = isLowConfWord ? 'rgba(217, 107, 0, 0.72)' : 'rgba(47, 111, 94, 0.45)';
          ctx.lineWidth = ultraThin;
          ctx.strokeRect(b.x * w, b.y * h, b.w * w, b.h * h);
        }
      });
    });

    // 2. 朗讀時，對當前唸到的詞套用螢光筆高亮效果（低信心為橘色，一般為黃色，透明度由滑桿控制）
    if (isPlaying && activeSentenceIdx >= 0 && activeSentenceIdx < state.sentenceWordBoxes.length) {
      const activeWords = state.sentenceWordBoxes[activeSentenceIdx] || [];
      const activeChars = state.sentenceChars[activeSentenceIdx] || [];
      const spokenStart = charStart;
      const spokenEnd = charStart + Math.max(1, charLength);

      let matched = activeWords.filter((wb) => wb.endChar > spokenStart && wb.startChar < spokenEnd);
      if (matched.length === 0 && activeWords.length > 0) {
        matched = [activeWords.reduce((best, cur) =>
          Math.abs(cur.startChar - spokenStart) < Math.abs(best.startChar - spokenStart) ? cur : best
        )];
      }

      const pad = Math.max(2, Math.round(displayScale * 3));
      const alpha = state.highlightAlpha;
      const lineAlpha = Math.min(0.95, alpha + 0.22);

      matched.forEach((wb) => {
        const b = wb.bbox;
        const rx = Math.max(0, b.x * w - pad);
        const ry = Math.max(0, b.y * h - pad);
        const rw = Math.min(w - rx, b.w * w + pad * 2);
        const rh = Math.min(h - ry, b.h * h + pad * 2);

        const isLowConfWord = activeChars.slice(wb.startChar, wb.endChar).some((c) => c.status === 'low-conf');
        ctx.fillStyle = isLowConfWord
          ? `rgba(255, 136, 0, ${alpha})`
          : `rgba(255, 235, 59, ${alpha})`;
        ctx.fillRect(rx, ry, rw, rh);

        ctx.fillStyle = isLowConfWord
          ? `rgba(217, 90, 0, ${lineAlpha})`
          : `rgba(255, 193, 7, ${lineAlpha})`;
        ctx.fillRect(rx, ry + rh - Math.max(2, displayScale * 2), rw, Math.max(2, displayScale * 2));
      });
    }
  }

  function renderHighlightedState(sentenceIndex, charStart, charLength, isPlaying) {
    const total = state.sentences.length;
    if (total === 0) {
      els.spotlightText.classList.add('is-placeholder');
      els.spotlightText.textContent = '尚未開始朗讀';
      els.focusText.textContent = '尚未載入朗讀文字';
      renderPhotoOverlay(-1, 0, 0, false);
      return;
    }

    const safeIdx = Math.max(0, Math.min(total - 1, sentenceIndex));
    const currentSentence = state.sentences[safeIdx];
    const currentChars = state.sentenceChars[safeIdx];

    els.spotlightText.classList.remove('is-placeholder');
    const spotlightHtml = buildRichSentenceHtml(currentChars, currentSentence, charStart, charLength, isPlaying, 'spoken-highlight');
    els.spotlightText.innerHTML = spotlightHtml;
    els.focusText.innerHTML = spotlightHtml;
    renderPhotoOverlay(safeIdx, charStart, charLength, isPlaying);

    // 不強制捲動／聚焦到筆記區，僅更新樣式狀態
    const items = els.sentenceList.querySelectorAll('.sentence-item');
    items.forEach((btn, idx) => {
      const isActive = idx === safeIdx;
      const wasActive = btn.classList.contains('is-active');
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-current', isActive ? 'true' : 'false');

      if (isActive) {
        btn.innerHTML = buildRichSentenceHtml(currentChars, currentSentence, charStart, charLength, isPlaying, 'inline-word-active');
      } else if (wasActive) {
        btn.innerHTML = buildRichSentenceHtml(state.sentenceChars[idx], state.sentences[idx], 0, 0, false, '');
      }
    });
  }

  function renderSentenceList() {
    els.sentenceList.innerHTML = '';
    if (!state.sentences.length) {
      els.sentenceList.innerHTML = '<p class="empty-transcript">尚無辨識結果</p>';
      els.charCount.textContent = '0 字';
      els.btnToggleEdit.disabled = true;
      els.btnCopy.disabled = true;
      return;
    }

    let lowConfCount = 0;
    let correctedCount = 0;
    state.sentenceChars.forEach((arr) => {
      arr.forEach((c) => {
        if (c.status === 'low-conf') lowConfCount++;
        if (c.status === 'corrected') correctedCount++;
      });
    });

    const totalChars = state.sentences.join('').length;
    els.charCount.textContent = `${totalChars} 字 / ${state.sentences.length} 句（低信心 ${lowConfCount}、訂正 ${correctedCount}）`;
    els.btnToggleEdit.disabled = false;
    els.btnCopy.disabled = false;

    const frag = document.createDocumentFragment();
    state.sentences.forEach((sentence, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sentence-item';
      btn.innerHTML = buildRichSentenceHtml(state.sentenceChars[idx], sentence, 0, 0, false, '');
      btn.dataset.index = String(idx);
      btn.addEventListener('click', () => {
        tts.playIndex(idx);
      });
      frag.appendChild(btn);
    });
    els.sentenceList.appendChild(frag);
    renderHighlightedState(0, 0, 0, false);
  }

  /**
   * 依據 rawItems 與「自動訂正語句」組裝句子、逐字狀態與詞級座標
   */
  function applyItemsWithAutocorrect() {
    if (!state.rawItems.length) return;

    const flatSentences = [];
    const flatChars = [];
    const flatBoxes = [];
    const flatWordBoxes = [];
    const fullLines = [];

    state.rawItems.forEach((item) => {
      const processedChars = window.Proofreader.applyToChars(item.rawChars || [], state.autocorrect);
      const itemText = processedChars.map((c) => c.ch).join('');
      fullLines.push(itemText);

      const parts = window.TtsEngine.splitSentences(itemText);
      let cursor = 0;
      parts.forEach((part) => {
        const start = itemText.indexOf(part, cursor);
        const sliceStart = start >= 0 ? start : cursor;
        const sliceEnd = sliceStart + part.length;
        cursor = sliceEnd;

        const slicedWordBoxes = (item.wordBoxes || [])
          .filter((wb) => wb.endChar > sliceStart && wb.startChar < sliceEnd)
          .map((wb) => ({
            startChar: Math.max(0, wb.startChar - sliceStart),
            endChar: Math.min(part.length, wb.endChar - sliceStart),
            bbox: wb.bbox
          }));

        flatSentences.push(part);
        flatChars.push(processedChars.slice(sliceStart, sliceEnd));
        flatBoxes.push(item.bboxes || []);
        flatWordBoxes.push(slicedWordBoxes);
      });
    });

    state.fullText = fullLines.join('\n');
    tts.stop();
    tts.sentences = flatSentences;
    tts.currentIndex = 0;
    tts._emitState();

    state.sentences = flatSentences;
    state.sentenceChars = flatChars;
    state.sentenceBBoxes = flatBoxes;
    state.sentenceWordBoxes = flatWordBoxes;
    state.activeHighlight = { sentenceIndex: 0, charStart: 0, charLength: 0 };

    renderSentenceList();
    updateCounter(0, state.sentences.length);
  }

  function applyManualEditedText(text) {
    state.rawItems = [];
    state.fullText = text;
    state.sentences = tts.setText(text);
    state.sentenceChars = state.sentences.map((s) =>
      Array.from(s).map((ch) => ({ ch, conf: 100, status: 'normal' }))
    );
    state.sentenceBBoxes = [];
    state.sentenceWordBoxes = [];
    state.activeHighlight = { sentenceIndex: 0, charStart: 0, charLength: 0 };
    renderSentenceList();
    updateCounter(0, state.sentences.length);
  }

  /* ========================================================================
     圖片載入、縮放、旋轉、框選與預覽繪製
     ======================================================================== */
  function applyZoomUI(keepCenter = true) {
    const clamped = Math.max(0.5, Math.min(3.0, Math.round(state.zoom * 100) / 100));
    state.zoom = clamped;
    els.zoomLabel.textContent = `${Math.round(clamped * 100)}%`;
    if (state.sourceImage) {
      const vp = els.zoomViewport;
      const oldW = els.canvasStage.offsetWidth || vp.clientWidth;
      const oldH = els.canvasStage.offsetHeight || vp.clientHeight;
      const centerRatioX = keepCenter && oldW > 0 ? (vp.scrollLeft + vp.clientWidth / 2) / oldW : 0.5;
      const centerRatioY = keepCenter && oldH > 0 ? (vp.scrollTop + vp.clientHeight / 2) / oldH : 0.5;

      const targetWidth = Math.max(180, Math.round(state.baseDisplayWidth * clamped));
      els.canvasStage.style.width = `${targetWidth}px`;

      if (keepCenter) {
        const newW = els.canvasStage.offsetWidth || targetWidth;
        const newH = els.canvasStage.offsetHeight || oldH;
        vp.scrollLeft = Math.max(0, centerRatioX * newW - vp.clientWidth / 2);
        vp.scrollTop = Math.max(0, centerRatioY * newH - vp.clientHeight / 2);
      }
    }
  }

  function updateCropBoxUI() {
    if (!state.cropRect) {
      els.cropBox.classList.add('hidden');
      els.btnClearCrop.classList.add('hidden');
      return;
    }
    const { x, y, w, h } = state.cropRect;
    els.cropBox.style.left = `${(x * 100).toFixed(2)}%`;
    els.cropBox.style.top = `${(y * 100).toFixed(2)}%`;
    els.cropBox.style.width = `${(w * 100).toFixed(2)}%`;
    els.cropBox.style.height = `${(h * 100).toFixed(2)}%`;
    els.cropBox.classList.remove('hidden');
    els.btnClearCrop.classList.remove('hidden');
  }

  function clearCrop() {
    state.cropRect = null;
    updateCropBoxUI();
  }

  function renderPreviewCanvas() {
    if (!state.sourceImage) {
      els.previewEmpty.classList.remove('hidden');
      els.previewWrap.classList.add('hidden');
      els.imageToolbar.classList.add('hidden');
      els.btnScan.disabled = true;
      clearCrop();
      return;
    }

    const src = state.sourceImage;
    const srcW = src.naturalWidth || src.width;
    const srcH = src.naturalHeight || src.height;
    const swap = state.rotation === 90 || state.rotation === 270;
    const outW = swap ? srcH : srcW;
    const outH = swap ? srcW : srcH;

    const canvas = els.previewCanvas;
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);

    ctx.save();
    ctx.translate(outW / 2, outH / 2);
    ctx.rotate((state.rotation * Math.PI) / 180);
    ctx.drawImage(src, -srcW / 2, -srcH / 2, srcW, srcH);
    ctx.restore();

    els.previewEmpty.classList.add('hidden');
    els.previewWrap.classList.remove('hidden');
    els.imageToolbar.classList.remove('hidden');
    els.btnScan.disabled = state.isScanning;

    const viewportW = Math.max(260, els.zoomViewport.clientWidth - 20);
    const fitByHeight = Math.round((460 * outW) / Math.max(1, outH));
    state.baseDisplayWidth = Math.max(220, Math.min(viewportW, fitByHeight, outW));
    applyZoomUI();

    state.sentenceBBoxes = [];
    state.sentenceWordBoxes = [];
    renderPhotoOverlay(-1, 0, 0, false);
    updateCropBoxUI();
  }

  function loadImageFile(file) {
    if (!file || !file.type.startsWith('image/')) {
      showToast('請選擇圖片檔案');
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      state.sourceImage = img;
      state.rotation = 0;
      state.zoom = 1.0;
      clearCrop();
      renderPreviewCanvas();
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      showToast('圖片讀取失敗');
    };
    img.src = url;
  }

  /* ========================================================================
     內建測試範例
     ======================================================================== */
  function createSampleImage(mode) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    if (mode === 'exam') {
      // 模擬真實國語／數學雙欄考卷：含檯燈陰影漸層、大小不同字體、注音符號、左右兩欄與數學分數 1/2
      canvas.width = 1200;
      canvas.height = 680;
      const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      grad.addColorStop(0, '#fcfbf7');
      grad.addColorStop(0.55, '#e8e2d5');
      grad.addColorStop(1, '#b8b0a0'); // 右下角模擬檯燈陰影
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // 頂部跨欄大標題（大字體）
      ctx.fillStyle = '#181818';
      ctx.font = 'bold 48px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
      ctx.textBaseline = 'top';
      ctx.fillText('期末綜合測驗卷（國語與數學）', 240, 38);

      // 左欄：國語閱讀題（中型字體 + 旁邊小注音干擾）
      ctx.font = 'bold 34px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
      ctx.fillText('1. 小明每天早起讀書，', 55, 150);
      ctx.fillText('養成良好的學習習慣。', 55, 206);

      ctx.fillText('2. 遇到不懂的生字時，', 55, 310);
      ctx.fillText('會主動查字典並記錄。', 55, 366);

      // 在左欄旁模擬小尺寸注音符號框
      ctx.font = '13px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
      ctx.fillText('ㄒㄧㄠˇ', 508, 152);
      ctx.fillText('ㄇㄧㄥˊ', 508, 172);

      // 右欄：數學分數應用題（位於陰影區內 + 上下疊排分數 1/2）
      ctx.font = 'bold 34px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
      ctx.fillText('3. 一塊披薩吃掉', 650, 155);
      // 繪製上下分數 1 / 2
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText('1', 935, 134);
      ctx.fillRect(928, 168, 30, 3);
      ctx.fillText('2', 935, 175);
      ctx.font = 'bold 34px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
      ctx.fillText('塊，', 970, 155);
      ctx.fillText('請問還剩下多少塊披薩？', 650, 220);

      ctx.fillText('4. 正方形邊長為 6 公分，', 650, 320);
      ctx.fillText('求面積是多少平方公分？', 650, 376);
    } else if (mode === 'horizontal') {
      canvas.width = 960;
      canvas.height = 520;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#141414';
      ctx.font = 'bold 42px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
      ctx.textBaseline = 'top';

      ctx.fillText('1. 明讀筆記支援離線中文掃描，', 60, 60);
      ctx.fillText('相鄰兩行文字會自動合併為同一題。', 60, 120);

      ctx.fillText('2. 每月收入 60,000 元，應如何分配？', 60, 270);
      ctx.fillText('請點選最合理的消費方式！', 60, 330);
    } else {
      canvas.width = 760;
      canvas.height = 820;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#141414';
      ctx.font = 'bold 54px "Noto Serif TC", "PMingLiU", "PingFang TC", "Microsoft JhengHei", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const cols = [
        '春眠不覺曉，',
        '處處聞啼鳥。',
        '夜來風雨聲，',
        '花落知多少。'
      ];

      const colSpacing = 148;
      const startX = canvas.width - 140;
      const startY = 120;
      const charSpacing = 112;

      cols.forEach((colText, colIdx) => {
        const x = startX - colIdx * colSpacing;
        Array.from(colText).forEach((ch, rowIdx) => {
          ctx.fillText(ch, x, startY + rowIdx * charSpacing);
        });
      });
    }

    state.sourceImage = canvas;
    state.rotation = 0;
    state.zoom = 1.0;
    clearCrop();
    renderPreviewCanvas();
  }

  /* ========================================================================
     執行離線 OCR 掃描
     ======================================================================== */
  async function runScan() {
    if (!state.sourceImage || state.isScanning) return;

    tts.stop();
    state.isScanning = true;
    els.btnScan.disabled = true;
    els.btnScanLabel.textContent = '辨識中…';
    els.ocrProgressBox.classList.remove('hidden');
    els.ocrProgressBar.style.width = '4%';
    els.ocrProgressPct.textContent = '4%';
    els.ocrProgressText.textContent = '準備圖片…';
    els.detectedBadge.classList.add('hidden');

    try {
      const targetCanvas = state.cropRect
        ? window.LayoutAnalyzer.cropCanvas(els.previewCanvas, state.cropRect)
        : els.previewCanvas;

      const result = await window.OcrEngine.recognizeImage(targetCanvas, {
        model: els.selectLang.value,
        direction: state.direction,
        examEnhance: state.examEnhance,
        cropRect: state.cropRect,
        onProgress: (text, pct) => {
          els.ocrProgressText.textContent = text;
          els.ocrProgressPct.textContent = `${pct}%`;
          els.ocrProgressBar.style.width = `${pct}%`;
        }
      });

      const dirText = result.orientation === 'vertical' ? '直書' : '橫書';
      els.detectedBadge.textContent = dirText;
      els.detectedBadge.classList.remove('hidden');

      state.rawItems = result.items || [];
      applyItemsWithAutocorrect();

      if (state.sentences.length === 0) {
        showToast('未辨識到文字，請嘗試切換模型');
      }
    } catch (err) {
      console.error('[OCR Error]', err);
      showToast(err.message || '辨識失敗');
    } finally {
      state.isScanning = false;
      els.btnScan.disabled = !state.sourceImage;
      els.btnScanLabel.textContent = '開始掃描';
      setTimeout(() => {
        els.ocrProgressBox.classList.add('hidden');
      }, 800);
    }
  }

  /* ========================================================================
     離線 PWA Service Worker
     ======================================================================== */
  function registerOfflineSupport() {
    const updateOnlineUI = () => {
      if (!navigator.onLine) {
        els.offlineBadge.className = 'status-pill status-offline';
        els.offlineBadgeText.textContent = '離線模式';
      }
    };

    window.addEventListener('offline', updateOnlineUI);
    window.addEventListener('online', () => {
      els.offlineBadge.className = 'status-pill status-ready';
      els.offlineBadgeText.textContent = '已就緒';
    });

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          reg.update().catch(() => {});
          const markReady = () => {
            if (!navigator.onLine) {
              updateOnlineUI();
            } else {
              els.offlineBadge.className = 'status-pill status-ready';
              els.offlineBadgeText.textContent = '已就緒';
            }
          };
          if (reg.active) {
            markReady();
          } else {
            navigator.serviceWorker.ready.then(markReady);
          }
        })
        .catch(() => {
          els.offlineBadge.className = 'status-pill status-ready';
          els.offlineBadgeText.textContent = '已就緒';
        });
    } else {
      els.offlineBadge.className = 'status-pill status-ready';
      els.offlineBadgeText.textContent = '已就緒';
    }

    if (!navigator.onLine) updateOnlineUI();
  }

  /* ========================================================================
     事件綁定
     ======================================================================== */
  function bindEvents() {
    els.btnFontDown.addEventListener('click', () => {
      state.fontScale -= 0.12;
      applyFontScale();
      savePrefs();
    });
    els.btnFontUp.addEventListener('click', () => {
      state.fontScale += 0.12;
      applyFontScale();
      savePrefs();
    });

    els.btnCamera.addEventListener('click', openCameraModal);
    els.btnGallery.addEventListener('click', () => els.inputFile.click());

    els.btnCameraGrid.addEventListener('click', () => {
      const show = els.cameraGrid.classList.toggle('hidden');
      const isVisible = !show;
      els.btnCameraGrid.classList.toggle('active', isVisible);
      els.btnCameraGrid.setAttribute('aria-pressed', String(isVisible));
    });
    els.btnCameraNative.addEventListener('click', () => {
      closeCameraModal();
      els.inputCamera.click();
    });
    els.btnCameraClose.addEventListener('click', closeCameraModal);
    els.btnCameraCapture.addEventListener('click', captureFromCamera);
    els.inputCamera.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) loadImageFile(e.target.files[0]);
      e.target.value = '';
    });
    els.inputFile.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) loadImageFile(e.target.files[0]);
      e.target.value = '';
    });

    ['dragenter', 'dragover'].forEach((evt) => {
      els.dropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        els.dropZone.classList.add('drag-over');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      els.dropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        els.dropZone.classList.remove('drag-over');
      });
    });
    els.dropZone.addEventListener('drop', (e) => {
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) loadImageFile(file);
    });
    window.addEventListener('paste', (e) => {
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          loadImageFile(item.getAsFile());
          break;
        }
      }
    });

    if (els.btnSampleExam) {
      els.btnSampleExam.addEventListener('click', () => createSampleImage('exam'));
    }
    els.btnSampleHoriz.addEventListener('click', () => createSampleImage('horizontal'));
    els.btnSampleVert.addEventListener('click', () => createSampleImage('vertical'));

    // 顯示／隱藏辨識框核選方塊與螢光筆透明度滑桿
    els.chkShowBoxes.addEventListener('change', () => {
      state.showBoxes = els.chkShowBoxes.checked;
      savePrefs();
      renderPhotoOverlay(
        tts.currentIndex,
        state.activeHighlight.charStart,
        state.activeHighlight.charLength,
        tts.isPlaying
      );
    });
    if (els.highlightAlphaSlider) {
      els.highlightAlphaSlider.addEventListener('input', (e) => {
        state.highlightAlpha = Number(e.target.value);
        els.highlightAlphaVal.textContent = `${Math.round(state.highlightAlpha * 100)}%`;
        savePrefs();
        renderPhotoOverlay(
          tts.currentIndex,
          state.activeHighlight.charStart,
          state.activeHighlight.charLength,
          tts.isPlaying
        );
      });
    }

    // 圖片縮放
    els.btnZoomIn.addEventListener('click', () => {
      state.zoom += 0.2;
      applyZoomUI();
    });
    els.btnZoomOut.addEventListener('click', () => {
      state.zoom -= 0.2;
      applyZoomUI();
    });
    els.btnZoomReset.addEventListener('click', () => {
      state.zoom = 1.0;
      applyZoomUI();
    });
    els.zoomViewport.addEventListener('wheel', (e) => {
      if (!state.sourceImage) return;
      e.preventDefault();
      state.zoom += e.deltaY < 0 ? 0.1 : -0.1;
      applyZoomUI();
    }, { passive: false });

    // 圖片區全螢幕切換（滿版檢視，相容所有手機、平板、桌面瀏覽器與 PWA）
    const syncPhotoFullscreenBtn = () => {
      const isFs = els.photoCard.classList.contains('is-fullscreen');
      els.btnPhotoFullscreen.textContent = isFs ? '退出全螢幕' : '全螢幕';
      if (state.sourceImage) {
        const vw = Math.max(260, els.zoomViewport.clientWidth - 20);
        const outW = els.previewCanvas.width;
        const outH = els.previewCanvas.height;
        const maxH = isFs ? Math.max(400, els.zoomViewport.clientHeight - 20) : 460;
        const fitByHeight = Math.round((maxH * outW) / Math.max(1, outH));
        state.baseDisplayWidth = Math.max(220, Math.min(vw, fitByHeight, outW));
        applyZoomUI();
      }
    };
    els.btnPhotoFullscreen.addEventListener('click', () => {
      const entering = !els.photoCard.classList.contains('is-fullscreen');
      els.photoCard.classList.toggle('is-fullscreen', entering);
      document.body.style.overflow = entering ? 'hidden' : '';
      syncPhotoFullscreenBtn();
    });

    // 圖片觸控雙指縮放 + 單指直接拖曳移動圖片 + 單指原地長按再拖曳框選區域 + 單指點擊播放
    const activePointers = new Map();
    let gestureMode = 'idle'; // 'idle' | 'pending' | 'pan' | 'crop' | 'pinch'
    let longPressTimer = null;
    let startClient = null;
    let startScroll = null;
    let dragStartRel = null;
    let pinchStartDist = 0;
    let pinchStartZoom = 1.0;

    const getRelPoint = (e) => {
      const rect = els.previewCanvas.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
      const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
      return { x, y };
    };

    const getPinchDist = () => {
      const pts = Array.from(activePointers.values());
      if (pts.length < 2) return 0;
      return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    };

    const clearLongPress = () => {
      if (longPressTimer) {
        clearTimeout(longPressTimer);
        longPressTimer = null;
      }
    };

    els.canvasStage.addEventListener('pointerdown', (e) => {
      if (!state.sourceImage) return;
      try { els.canvasStage.setPointerCapture(e.pointerId); } catch (_) {}
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointers.size === 2) {
        clearLongPress();
        els.canvasStage.classList.remove('is-cropping', 'is-panning');
        gestureMode = 'pinch';
        pinchStartDist = Math.max(10, getPinchDist());
        pinchStartZoom = state.zoom;
      } else if (activePointers.size === 1 && gestureMode !== 'pinch') {
        gestureMode = 'pending';
        startClient = { x: e.clientX, y: e.clientY };
        startScroll = { left: els.zoomViewport.scrollLeft, top: els.zoomViewport.scrollTop };
        dragStartRel = getRelPoint(e);

        clearLongPress();
        longPressTimer = setTimeout(() => {
          if (gestureMode === 'pending') {
            gestureMode = 'crop';
            els.canvasStage.classList.add('is-cropping');
            state.cropRect = { x: dragStartRel.x, y: dragStartRel.y, w: 0, h: 0 };
            updateCropBoxUI();
            if (navigator.vibrate) {
              try { navigator.vibrate(20); } catch (_) {}
            }
            showToast('已進入框選模式，拖曳即可選取掃描範圍');
          }
        }, 380);
      }
    });

    els.canvasStage.addEventListener('pointermove', (e) => {
      if (activePointers.has(e.pointerId)) {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (activePointers.size === 2 || gestureMode === 'pinch') {
        const dist = getPinchDist();
        if (pinchStartDist > 0 && dist > 0) {
          state.zoom = pinchStartZoom * (dist / pinchStartDist);
          applyZoomUI(true);
        }
        return;
      }

      if (gestureMode === 'pending' && startClient) {
        const moved = Math.hypot(e.clientX - startClient.x, e.clientY - startClient.y);
        if (moved > 8) {
          // 還沒長按就開始移動 -> 進入單指拖曳移動圖片模式
          clearLongPress();
          gestureMode = 'pan';
          els.canvasStage.classList.add('is-panning');
        }
      }

      if (gestureMode === 'pan' && startClient && startScroll) {
        els.zoomViewport.scrollLeft = startScroll.left - (e.clientX - startClient.x);
        els.zoomViewport.scrollTop = startScroll.top - (e.clientY - startClient.y);
        return;
      }

      if (gestureMode === 'crop' && dragStartRel) {
        const cur = getRelPoint(e);
        state.cropRect = {
          x: Math.min(dragStartRel.x, cur.x),
          y: Math.min(dragStartRel.y, cur.y),
          w: Math.abs(cur.x - dragStartRel.x),
          h: Math.abs(cur.y - dragStartRel.y)
        };
        updateCropBoxUI();
      }
    });

    const endPointer = (e) => {
      activePointers.delete(e.pointerId);
      clearLongPress();
      els.canvasStage.classList.remove('is-cropping', 'is-panning');

      if (gestureMode === 'pinch') {
        if (activePointers.size === 0) {
          gestureMode = 'idle';
          pinchStartDist = 0;
        }
        return;
      }

      const finishedMode = gestureMode;
      if (activePointers.size === 0) {
        gestureMode = 'idle';
      }

      if (finishedMode === 'pending') {
        // 單指原地輕點：從點擊到的詞／句位置開始朗讀
        const cur = getRelPoint(e);
        let hitIdx = -1;
        if (state.sentenceWordBoxes.length > 0) {
          hitIdx = state.sentenceWordBoxes.findIndex((wBoxes) =>
            (wBoxes || []).some((wb) => {
              const b = wb.bbox;
              return cur.x >= b.x - 0.015 && cur.x <= b.x + b.w + 0.015 &&
                cur.y >= b.y - 0.015 && cur.y <= b.y + b.h + 0.015;
            })
          );
        }
        if (hitIdx < 0 && state.sentenceBBoxes.length > 0) {
          hitIdx = state.sentenceBBoxes.findIndex((boxes) =>
            (boxes || []).some((b) =>
              cur.x >= b.x - 0.02 && cur.x <= b.x + b.w + 0.02 &&
              cur.y >= b.y - 0.02 && cur.y <= b.y + b.h + 0.02
            )
          );
        }
        if (hitIdx >= 0) {
          tts.playIndex(hitIdx);
        }
      } else if (finishedMode === 'crop') {
        if (!state.cropRect || state.cropRect.w < 0.03 || state.cropRect.h < 0.03) {
          clearCrop();
        }
      }
    };
    els.canvasStage.addEventListener('pointerup', endPointer);
    els.canvasStage.addEventListener('pointercancel', endPointer);
    els.btnClearCrop.addEventListener('click', clearCrop);

    els.btnRotateLeft.addEventListener('click', () => {
      state.rotation = (state.rotation + 270) % 360;
      clearCrop();
      renderPreviewCanvas();
    });
    els.btnRotateRight.addEventListener('click', () => {
      state.rotation = (state.rotation + 90) % 360;
      clearCrop();
      renderPreviewCanvas();
    });
    els.btnClearImage.addEventListener('click', () => {
      state.sourceImage = null;
      state.rotation = 0;
      state.zoom = 1.0;
      renderPreviewCanvas();
    });

    els.selectLang.addEventListener('change', savePrefs);
    els.directionControl.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      state.direction = btn.dataset.dir;
      els.directionControl.querySelectorAll('.seg-btn').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-checked', String(active));
      });
    });
    if (els.chkExamEnhance) {
      els.chkExamEnhance.addEventListener('change', () => {
        state.examEnhance = els.chkExamEnhance.checked;
        savePrefs();
      });
    }
    els.chkAutocorrect.addEventListener('change', () => {
      state.autocorrect = els.chkAutocorrect.checked;
      savePrefs();
      if (state.rawItems.length > 0) {
        applyItemsWithAutocorrect();
      }
    });

    els.btnScan.addEventListener('click', runScan);

    els.btnPlayPause.addEventListener('click', () => tts.togglePlayPause());
    els.btnPrev.addEventListener('click', () => tts.prev());
    els.btnNext.addEventListener('click', () => tts.next());
    els.btnStop.addEventListener('click', () => tts.stop());

    els.photoBtnPlayPause.addEventListener('click', () => tts.togglePlayPause());
    els.photoBtnPrev.addEventListener('click', () => tts.prev());
    els.photoBtnNext.addEventListener('click', () => tts.next());
    els.photoBtnStop.addEventListener('click', () => tts.stop());

    const updateRate = (newRate) => {
      const clamped = Math.min(2.0, Math.max(0.5, Math.round(newRate * 10) / 10));
      applyRateUI(clamped);
      tts.setRate(clamped);
      savePrefs();
    };
    els.speedSlider.addEventListener('input', (e) => updateRate(Number(e.target.value)));
    els.speedPresets.forEach((btn) => {
      btn.addEventListener('click', () => updateRate(Number(btn.dataset.rate)));
    });
    els.selectVoice.addEventListener('change', (e) => {
      tts.setVoice(e.target.value);
    });

    els.btnToggleEdit.addEventListener('click', () => {
      tts.stop();
      els.editTextarea.value = state.fullText;
      els.editContainer.classList.remove('hidden');
      els.sentenceList.classList.add('hidden');
      els.editTextarea.focus();
    });
    els.btnCancelEdit.addEventListener('click', () => {
      els.editContainer.classList.add('hidden');
      els.sentenceList.classList.remove('hidden');
    });
    els.btnSaveEdit.addEventListener('click', () => {
      const edited = els.editTextarea.value.trim();
      els.editContainer.classList.add('hidden');
      els.sentenceList.classList.remove('hidden');
      applyManualEditedText(edited);
    });
    els.btnCopy.addEventListener('click', async () => {
      if (!state.fullText) return;
      try {
        await navigator.clipboard.writeText(state.fullText);
        showToast('已複製全文');
      } catch (_) {
        showToast('無法存取剪貼簿');
      }
    });

    const openFocus = () => {
      els.focusModal.classList.remove('hidden');
      document.body.style.overflow = 'hidden';
      renderHighlightedState(
        tts.currentIndex,
        state.activeHighlight.charStart,
        state.activeHighlight.charLength,
        tts.isPlaying
      );
    };
    const closeFocus = () => {
      els.focusModal.classList.add('hidden');
      document.body.style.overflow = '';
    };
    els.btnFullscreenFocus.addEventListener('click', openFocus);
    els.btnCloseFocus.addEventListener('click', closeFocus);
    els.focusPlayPause.addEventListener('click', () => tts.togglePlayPause());
    els.focusPrev.addEventListener('click', () => tts.prev());
    els.focusNext.addEventListener('click', () => tts.next());
    els.focusSpeedDown.addEventListener('click', () => updateRate(state.rate - 0.1));
    els.focusSpeedUp.addEventListener('click', () => updateRate(state.rate + 0.1));
    els.focusFontDown.addEventListener('click', () => {
      state.fontScale -= 0.15;
      applyFontScale();
      savePrefs();
    });
    els.focusFontUp.addEventListener('click', () => {
      state.fontScale += 0.15;
      applyFontScale();
      savePrefs();
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!els.focusModal.classList.contains('hidden')) closeFocus();
        if (!els.cameraModal.classList.contains('hidden')) closeCameraModal();
        if (els.photoCard.classList.contains('is-fullscreen')) {
          els.photoCard.classList.remove('is-fullscreen');
          document.body.style.overflow = '';
          els.btnPhotoFullscreen.textContent = '全螢幕';
        }
      }
    });
  }

  /* ========================================================================
     內建相機取景（含對齊方格線）
     ======================================================================== */
  let cameraStream = null;

  async function openCameraModal() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      els.inputCamera.click();
      return;
    }

    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        },
        audio: false
      });
      els.cameraVideo.srcObject = cameraStream;
      els.cameraModal.classList.remove('hidden');
      document.body.style.overflow = 'hidden';
    } catch (_) {
      showToast('無法開啟即時相機，改用系統相機');
      els.inputCamera.click();
    }
  }

  function closeCameraModal() {
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => t.stop());
      cameraStream = null;
    }
    els.cameraVideo.srcObject = null;
    els.cameraModal.classList.add('hidden');
    document.body.style.overflow = '';
  }

  function captureFromCamera() {
    const video = els.cameraVideo;
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return;

    const canvas = document.createElement('canvas');
    canvas.width = vw;
    canvas.height = vh;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, vw, vh);

    closeCameraModal();
    state.sourceImage = canvas;
    state.rotation = 0;
    state.zoom = 1.0;
    clearCrop();
    renderPreviewCanvas();
  }

  loadPrefs();
  tts.setRate(state.rate);
  bindEvents();
  registerOfflineSupport();
})();
