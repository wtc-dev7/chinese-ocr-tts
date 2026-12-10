/**
 * 文字辨識轉語音生成 — 全螢幕照片極簡介面控制程式
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'mingdu_prefs_v6';
  const SPEED_CYCLE = [1.0, 0.7, 1.2];

  const els = {
    offlineBadge: document.getElementById('offline-badge'),
    offlineBadgeText: document.getElementById('offline-badge-text'),

    btnCamera: document.getElementById('btn-camera'),
    btnDockScan: document.getElementById('btn-dock-scan'),
    dockScanLabel: document.getElementById('dock-scan-label'),
    btnPlayPause: document.getElementById('btn-play-pause'),
    iconPlay: document.getElementById('icon-play'),
    iconPause: document.getElementById('icon-pause'),
    playLabel: document.getElementById('play-label'),
    btnSpeedCycle: document.getElementById('btn-speed-cycle'),
    speedValue: document.getElementById('speed-value'),
    btnGuide: document.getElementById('btn-guide'),
    btnSettings: document.getElementById('btn-settings'),

    settingsDrawer: document.getElementById('settings-drawer'),
    settingsBackdrop: document.getElementById('settings-backdrop'),
    btnCloseSettings: document.getElementById('btn-close-settings'),

    btnGallery: document.getElementById('btn-gallery'),
    btnScan: document.getElementById('btn-scan'),
    btnScanLabel: document.getElementById('btn-scan-label'),
    btnSampleExam: document.getElementById('btn-sample-exam'),
    btnSampleHoriz: document.getElementById('btn-sample-horiz'),
    btnSampleVert: document.getElementById('btn-sample-vert'),
    btnClearCrop: document.getElementById('btn-clear-crop'),

    inputCamera: document.getElementById('input-camera'),
    inputFile: document.getElementById('input-file'),

    imageToolbar: document.getElementById('image-toolbar'),
    btnZoomOut: document.getElementById('btn-zoom-out'),
    zoomLabel: document.getElementById('zoom-label'),
    btnZoomIn: document.getElementById('btn-zoom-in'),
    btnZoomReset: document.getElementById('btn-zoom-reset'),
    btnRotateLeft: document.getElementById('btn-rotate-left'),
    btnRotateRight: document.getElementById('btn-rotate-right'),
    btnClearImage: document.getElementById('btn-clear-image'),

    selectLang: document.getElementById('select-lang'),
    directionControl: document.getElementById('direction-control'),
    chkExamEnhance: document.getElementById('chk-exam-enhance'),
    chkAutocorrect: document.getElementById('chk-autocorrect'),
    chkShowBoxes: document.getElementById('chk-show-boxes'),
    chkCurveTolerance: document.getElementById('chk-curve-tolerance'),
    highlightAlphaSlider: document.getElementById('highlight-alpha-slider'),
    highlightAlphaVal: document.getElementById('highlight-alpha-val'),

    btnPrev: document.getElementById('btn-prev'),
    btnNext: document.getElementById('btn-next'),
    btnStop: document.getElementById('btn-stop'),
    btnFullscreenFocus: document.getElementById('btn-fullscreen-focus'),
    speedSlider: document.getElementById('speed-slider'),
    speedDetailVal: document.getElementById('speed-detail-val'),
    selectVoice: document.getElementById('select-voice'),
    btnFontDown: document.getElementById('btn-font-down'),
    btnFontUp: document.getElementById('btn-font-up'),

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
    centerProgressOverlay: document.getElementById('center-progress-overlay'),
    centerProgressText: document.getElementById('center-progress-text'),
    centerProgressFill: document.getElementById('center-progress-fill'),
    centerProgressPct: document.getElementById('center-progress-pct'),

    detectedBadge: document.getElementById('detected-badge'),
    charCount: document.getElementById('char-count'),
    btnToggleEdit: document.getElementById('btn-toggle-edit'),
    btnCopy: document.getElementById('btn-copy'),
    sentenceList: document.getElementById('sentence-list'),
    editContainer: document.getElementById('edit-container'),
    editTextarea: document.getElementById('edit-textarea'),
    btnSaveEdit: document.getElementById('btn-save-edit'),
    btnCancelEdit: document.getElementById('btn-cancel-edit'),

    cameraModal: document.getElementById('camera-modal'),
    cameraVideo: document.getElementById('camera-video'),
    cameraGrid: document.getElementById('camera-grid'),
    btnCameraGrid: document.getElementById('btn-camera-grid'),
    btnCameraNative: document.getElementById('btn-camera-native'),
    btnCameraClose: document.getElementById('btn-camera-close'),
    btnCameraCapture: document.getElementById('btn-camera-capture'),
    btnCameraCaptureTl: document.getElementById('btn-camera-capture-tl'),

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

    guideModal: document.getElementById('guide-modal'),
    guideBackdrop: document.getElementById('guide-backdrop'),
    btnGuideClose: document.getElementById('btn-guide-close'),
    guidePageIndicator: document.getElementById('guide-page-indicator'),
    guideStepBadge: document.getElementById('guide-step-badge'),
    guideCardTitle: document.getElementById('guide-card-title'),
    guideCardText: document.getElementById('guide-card-text'),
    guideCardTip: document.getElementById('guide-card-tip'),
    btnGuidePrev: document.getElementById('btn-guide-prev'),
    btnGuideNext: document.getElementById('btn-guide-next'),

    toast: document.getElementById('toast')
  };

  const state = {
    sourceImage: null,
    rotation: 0,
    zoom: 1.0,
    baseDisplayWidth: 640,
    cropRect: null,
    direction: 'auto',
    examEnhance: true,
    autocorrect: true,
    showBoxes: true,
    curveTolerance: false,
    highlightAlpha: 0.5,
    isScanning: false,
    hasScanned: false,
    rawItems: [],
    fullText: '',
    sentences: [],
    sentenceChars: [],
    sentenceBBoxes: [],
    sentenceWordBoxes: [],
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
    }, 2200);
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
      if (typeof saved.curveTolerance === 'boolean') state.curveTolerance = saved.curveTolerance;
      if (typeof saved.highlightAlpha === 'number') state.highlightAlpha = saved.highlightAlpha;
      if (typeof saved.model === 'string') {
        const hasOption = Array.from(els.selectLang.options).some((o) => o.value === saved.model);
        if (hasOption) els.selectLang.value = saved.model;
      }
    } catch (_) {}

    els.chkExamEnhance.checked = state.examEnhance;
    els.chkAutocorrect.checked = state.autocorrect;
    els.chkShowBoxes.checked = state.showBoxes;
    if (els.chkCurveTolerance) els.chkCurveTolerance.checked = state.curveTolerance;
    els.highlightAlphaSlider.value = String(state.highlightAlpha);
    els.highlightAlphaVal.textContent = `${Math.round(state.highlightAlpha * 100)}%`;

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
        curveTolerance: state.curveTolerance,
        highlightAlpha: state.highlightAlpha,
        model: els.selectLang.value
      }));
    } catch (_) {}
  }

  function applyFontScale() {
    const s = Math.max(0.75, Math.min(1.8, state.fontScale));
    state.fontScale = Math.round(s * 100) / 100;
    document.documentElement.style.setProperty('--reader-font-size', `${(1.08 * state.fontScale).toFixed(2)}rem`);
    document.documentElement.style.setProperty('--focus-font-size', `${(2.5 * state.fontScale).toFixed(2)}rem`);
  }

  function applyRateUI(rate) {
    const fixed = Number(rate).toFixed(1);
    state.rate = Number(fixed);
    els.speedSlider.value = fixed;
    els.speedValue.textContent = `${fixed}x`;
    els.speedDetailVal.textContent = `${fixed}x`;
    els.focusSpeedLabel.textContent = `${fixed}x`;
  }

  function updatePlayButtonIcons(isPlaying, isPaused) {
    const showPause = isPlaying && !isPaused;
    els.iconPlay.classList.toggle('hidden', showPause);
    els.iconPause.classList.toggle('hidden', !showPause);
    els.focusIconPlay.classList.toggle('hidden', showPause);
    els.focusIconPause.classList.toggle('hidden', !showPause);
    els.playLabel.textContent = showPause ? '暫停' : '朗讀';
    els.btnPlayPause.setAttribute('aria-label', showPause ? '暫停朗讀' : '開始朗讀');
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
      els.btnPlayPause.disabled = !hasText && !state.sourceImage;
      els.btnPrev.disabled = !hasText || currentIndex <= 0;
      els.btnNext.disabled = !hasText || currentIndex >= total - 1;
      els.btnStop.disabled = !isPlaying && !isPaused;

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
    els.spotlightCounter.textContent = `${displayIdx}/${total}`;
    els.focusCounter.textContent = `${displayIdx} / ${total}`;
  }

  /* ========================================================================
     逐字信心度（紅字）、自動訂正（藍字）與照片螢光筆疊加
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

    const displayScale = w / Math.max(1, els.previewCanvas.clientWidth || w);
    const ultraThin = Math.max(0.8, displayScale * 0.9);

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

  function showCenterProgress(text, pct) {
    if (!els.centerProgressOverlay) return;
    const clamped = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    els.centerProgressOverlay.classList.remove('hidden');
    if (text) els.centerProgressText.textContent = text;
    els.centerProgressFill.style.width = `${clamped}%`;
    els.centerProgressPct.textContent = `${clamped}%`;
  }

  function hideCenterProgress() {
    if (!els.centerProgressOverlay) return;
    els.centerProgressOverlay.classList.add('hidden');
  }

  let marqueeSentenceIdx = -1;
  let marqueeShift = 0;

  function updateSpotlightMarquee(track, charStart, isPlaying) {
    if (!track) return;
    const containerW = els.spotlightText.clientWidth;
    const trackW = track.scrollWidth;
    if (!containerW || trackW <= containerW) {
      marqueeShift = 0;
      track.style.transform = 'translateX(0px)';
      return;
    }
    const activeEl = track.querySelector('.spoken-highlight');
    if (!activeEl) {
      if (!isPlaying && charStart === 0) {
        marqueeShift = 0;
        track.style.transform = 'translateX(0px)';
      }
      return;
    }
    const activeCenter = activeEl.offsetLeft + activeEl.offsetWidth / 2;
    const halfBox = containerW / 2;
    const maxShift = Math.max(0, trackW - containerW);
    const targetShift = Math.min(maxShift, Math.max(0, Math.round(activeCenter - halfBox)));
    if (targetShift !== marqueeShift) {
      marqueeShift = targetShift;
      track.style.transform = `translateX(${-marqueeShift}px)`;
    }
  }

  function renderHighlightedState(sentenceIndex, charStart, charLength, isPlaying) {
    const total = state.sentences.length;
    if (total === 0) {
      marqueeSentenceIdx = -1;
      marqueeShift = 0;
      els.spotlightText.classList.add('is-placeholder');
      els.spotlightText.textContent = state.sourceImage
        ? (state.cropRect ? '已框選範圍，請點擊「掃描」開始辨識' : '已載入照片，可框選範圍或點擊「掃描」')
        : '請拍照或於設定選擇圖片';
      els.focusText.textContent = '尚未載入朗讀文字';
      renderPhotoOverlay(-1, 0, 0, false);
      return;
    }

    const safeIdx = Math.max(0, Math.min(total - 1, sentenceIndex));
    const currentSentence = state.sentences[safeIdx];
    const currentChars = state.sentenceChars[safeIdx];

    els.spotlightText.classList.remove('is-placeholder');
    const spotlightHtml = buildRichSentenceHtml(currentChars, currentSentence, charStart, charLength, isPlaying, 'spoken-highlight');

    let track = els.spotlightText.querySelector('.spotlight-track');
    const isNewSentence = !track || marqueeSentenceIdx !== safeIdx;
    if (!track) {
      els.spotlightText.textContent = '';
      track = document.createElement('span');
      track.className = 'spotlight-track';
      els.spotlightText.appendChild(track);
    }
    if (isNewSentence) {
      marqueeSentenceIdx = safeIdx;
      marqueeShift = 0;
      track.style.transition = 'none';
      track.style.transform = 'translateX(0px)';
    }
    track.innerHTML = spotlightHtml;
    if (isNewSentence) {
      void track.offsetWidth;
      track.style.transition = '';
    }
    updateSpotlightMarquee(track, charStart, isPlaying);
    els.focusText.innerHTML = spotlightHtml;
    renderPhotoOverlay(safeIdx, charStart, charLength, isPlaying);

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
    els.btnPlayPause.disabled = flatSentences.length === 0;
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
    els.btnPlayPause.disabled = state.sentences.length === 0;
  }

  /* ========================================================================
     圖片載入、中央縮放、旋轉與預覽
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

  function syncScanButtons() {
    const disabled = !state.sourceImage || state.isScanning;
    els.btnScan.disabled = disabled;
    els.btnScanLabel.textContent = state.isScanning ? '辨識中…' : (state.hasScanned ? '重新掃描' : '開始掃描');
    if (els.btnDockScan) {
      els.btnDockScan.disabled = disabled;
      els.dockScanLabel.textContent = state.isScanning ? '辨識中…' : '掃描';
    }
  }

  function renderPreviewCanvas() {
    if (!state.sourceImage) {
      els.previewEmpty.classList.remove('hidden');
      els.previewWrap.classList.add('hidden');
      els.imageToolbar.classList.add('hidden');
      state.rawItems = [];
      state.sentences = [];
      state.sentenceChars = [];
      state.fullText = '';
      state.hasScanned = false;
      tts.stop();
      tts.sentences = [];
      tts.currentIndex = 0;
      els.btnPlayPause.disabled = true;
      syncScanButtons();
      clearCrop();
      renderSentenceList();
      updateCounter(0, 0);
      renderHighlightedState(0, 0, 0, false);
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

    const vw = Math.max(260, els.zoomViewport.clientWidth - 28);
    const vh = Math.max(260, els.zoomViewport.clientHeight - 165);
    const fitByHeight = Math.round((vh * outW) / Math.max(1, outH));
    state.baseDisplayWidth = Math.max(220, Math.min(vw, fitByHeight, outW));
    applyZoomUI(false);

    state.rawItems = [];
    state.sentences = [];
    state.sentenceChars = [];
    state.fullText = '';
    state.sentenceBBoxes = [];
    state.sentenceWordBoxes = [];
    state.hasScanned = false;
    tts.stop();
    tts.sentences = [];
    tts.currentIndex = 0;
    els.btnPlayPause.disabled = true;
    syncScanButtons();
    renderSentenceList();
    updateCounter(0, 0);
    renderHighlightedState(0, 0, 0, false);
    updateCropBoxUI();
  }

  function loadImageFile(file) {
    if (!file || !file.type.startsWith('image/')) {
      showToast('請選擇圖片檔案');
      return;
    }
    showCenterProgress('正在讀取圖片…', 35);
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      hideCenterProgress();
      state.sourceImage = img;
      state.rotation = 0;
      state.zoom = 1.0;
      clearCrop();
      renderPreviewCanvas();
      closeSettingsDrawer();
      showToast('已載入圖片，可框選範圍或點擊「掃描」');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      hideCenterProgress();
      showToast('圖片讀取失敗');
    };
    img.src = url;
  }

  function createSampleImage(mode) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    if (mode === 'exam') {
      canvas.width = 1200;
      canvas.height = 680;
      const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      grad.addColorStop(0, '#fcfbf7');
      grad.addColorStop(0.55, '#e8e2d5');
      grad.addColorStop(1, '#b8b0a0');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#181818';
      ctx.font = 'bold 48px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
      ctx.textBaseline = 'top';
      ctx.fillText('期末綜合測驗卷（國語與數學）', 240, 38);

      ctx.font = 'bold 34px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
      ctx.fillText('1. 小明每天早起讀書，', 55, 150);
      ctx.fillText('養成良好的學習習慣。', 55, 206);
      ctx.fillText('2. 遇到不懂的生字時，', 55, 310);
      ctx.fillText('會主動查字典並記錄。', 55, 366);

      ctx.font = '13px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
      ctx.fillText('ㄒㄧㄠˇ', 508, 152);
      ctx.fillText('ㄇㄧㄥˊ', 508, 172);

      ctx.font = 'bold 34px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
      ctx.fillText('3. 一塊披薩吃掉', 650, 155);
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

      ctx.fillText('1. 文字辨識轉語音生成支援離線中文，', 60, 60);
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

      const cols = ['春眠不覺曉，', '處處聞啼鳥。', '夜來風雨聲，', '花落知多少。'];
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
    closeSettingsDrawer();
    showToast('已載入範例圖片，可框選範圍或點擊「掃描」');
  }

  /* ========================================================================
     離線 OCR 掃描
     ======================================================================== */
  async function runScan(autoPlayAfter = false) {
    if (!state.sourceImage || state.isScanning) return;

    tts.stop();
    state.isScanning = true;
    syncScanButtons();
    showCenterProgress('正在準備辨識…', 5);
    els.detectedBadge.classList.add('hidden');
    // 讓瀏覽器先繪製畫面中央的轉圈圈與進度條，避免第二次掃描因同步運算過快而看不到提示
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 20)));

    try {
      const targetCanvas = state.cropRect
        ? window.LayoutAnalyzer.cropCanvas(els.previewCanvas, state.cropRect)
        : els.previewCanvas;

      const result = await window.OcrEngine.recognizeImage(targetCanvas, {
        model: els.selectLang.value,
        direction: state.direction,
        examEnhance: state.examEnhance,
        curveTolerance: state.curveTolerance,
        cropRect: state.cropRect,
        onProgress: (text, pct) => {
          showCenterProgress(text || '正在離線辨識文字…', pct);
        }
      });

      const dirText = result.orientation === 'vertical' ? '直書' : '橫書';
      els.detectedBadge.textContent = dirText;
      els.detectedBadge.classList.remove('hidden');

      state.rawItems = result.items || [];
      state.hasScanned = true;
      applyItemsWithAutocorrect();

      if (state.sentences.length === 0) {
        showToast('未辨識到文字，請於設定切換模型');
      } else if (autoPlayAfter) {
        tts.play();
      }
    } catch (err) {
      console.error('[OCR Error]', err);
      showToast(err.message || '辨識失敗');
    } finally {
      state.isScanning = false;
      syncScanButtons();
      hideCenterProgress();
    }
  }

  /* ========================================================================
     設定抽屜與相機
     ======================================================================== */
  function openSettingsDrawer() {
    els.settingsDrawer.classList.remove('hidden');
  }

  function closeSettingsDrawer() {
    els.settingsDrawer.classList.add('hidden');
  }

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
    } catch (_) {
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
  }

  function captureFromCamera() {
    const video = els.cameraVideo;
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return;

    const canvas = document.createElement('canvas');
    canvas.width = vw;
    canvas.height = vh;
    canvas.getContext('2d').drawImage(video, 0, 0, vw, vh);

    closeCameraModal();
    state.sourceImage = canvas;
    state.rotation = 0;
    state.zoom = 1.0;
    clearCrop();
    renderPreviewCanvas();
    showToast('已拍攝照片，可框選範圍或點擊「掃描」');
  }

  /* ========================================================================
     PWA Service Worker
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
            if (!navigator.onLine) updateOnlineUI();
            else {
              els.offlineBadge.className = 'status-pill status-ready';
              els.offlineBadgeText.textContent = '已就緒';
            }
          };
          if (reg.active) markReady();
          else navigator.serviceWorker.ready.then(markReady);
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
    // 主畫面懸浮功能列：拍照、掃描、播放控制、速度、設定
    els.btnCamera.addEventListener('click', openCameraModal);
    if (els.btnDockScan) {
      els.btnDockScan.addEventListener('click', () => runScan());
    }

    els.btnPlayPause.addEventListener('click', () => {
      tts.togglePlayPause();
    });

    els.btnSpeedCycle.addEventListener('click', () => {
      const idx = SPEED_CYCLE.indexOf(state.rate);
      const nextRate = idx >= 0 ? SPEED_CYCLE[(idx + 1) % SPEED_CYCLE.length] : SPEED_CYCLE[0];
      applyRateUI(nextRate);
      tts.setRate(nextRate);
      savePrefs();
    });

    els.btnSettings.addEventListener('click', openSettingsDrawer);
    els.btnCloseSettings.addEventListener('click', closeSettingsDrawer);
    els.settingsBackdrop.addEventListener('click', closeSettingsDrawer);

    // 相機與檔案上傳
    els.btnCameraGrid.addEventListener('click', () => {
      const hidden = els.cameraGrid.classList.toggle('hidden');
      els.btnCameraGrid.classList.toggle('active', !hidden);
      els.btnCameraGrid.setAttribute('aria-pressed', String(!hidden));
    });
    els.btnCameraNative.addEventListener('click', () => {
      closeCameraModal();
      els.inputCamera.click();
    });
    els.btnCameraClose.addEventListener('click', closeCameraModal);
    els.btnCameraCapture.addEventListener('click', captureFromCamera);
    if (els.btnCameraCaptureTl) {
      els.btnCameraCaptureTl.addEventListener('click', captureFromCamera);
    }

    els.btnGallery.addEventListener('click', () => els.inputFile.click());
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

    // 範例與掃描
    els.btnSampleExam.addEventListener('click', () => createSampleImage('exam'));
    els.btnSampleHoriz.addEventListener('click', () => createSampleImage('horizontal'));
    els.btnSampleVert.addEventListener('click', () => createSampleImage('vertical'));
    els.btnScan.addEventListener('click', () => {
      closeSettingsDrawer();
      runScan();
    });

    // 徹底禁止 iPad / iOS Safari 在畫布長按時跳出系統文字選取框與長按選單
    ['contextmenu', 'selectstart'].forEach((evt) => {
      els.canvasStage.addEventListener(evt, (e) => e.preventDefault());
      els.zoomViewport.addEventListener(evt, (e) => {
        if (e.target.closest('#canvas-stage')) e.preventDefault();
      });
    });

    // 圖片觸控手勢：雙指縮放、單指直接拖曳移動、單指原地長按(380ms)拖曳框選、單指輕點播放、單指快點兩下取消框選
    const activePointers = new Map();
    let gestureMode = 'idle'; // 'idle' | 'pending' | 'pan' | 'crop' | 'pinch'
    let longPressTimer = null;
    let singleTapTimer = null;
    let lastTapTime = 0;
    let lastTapPos = null;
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

    const triggerTapPlay = (curRel) => {
      let hitIdx = -1;
      if (state.sentenceWordBoxes.length > 0) {
        hitIdx = state.sentenceWordBoxes.findIndex((wBoxes) =>
          (wBoxes || []).some((wb) => {
            const b = wb.bbox;
            return curRel.x >= b.x - 0.015 && curRel.x <= b.x + b.w + 0.015 &&
              curRel.y >= b.y - 0.015 && curRel.y <= b.y + b.h + 0.015;
          })
        );
      }
      if (hitIdx < 0 && state.sentenceBBoxes.length > 0) {
        hitIdx = state.sentenceBBoxes.findIndex((boxes) =>
          (boxes || []).some((b) =>
            curRel.x >= b.x - 0.02 && curRel.x <= b.x + b.w + 0.02 &&
            curRel.y >= b.y - 0.02 && curRel.y <= b.y + b.h + 0.02
          )
        );
      }
      if (hitIdx >= 0) {
        tts.playIndex(hitIdx);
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
            showToast('框選模式：拖曳選取掃描範圍');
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
        const now = Date.now();
        const curClient = { x: e.clientX, y: e.clientY };
        const curRel = getRelPoint(e);
        const isDoubleTap = lastTapPos &&
          (now - lastTapTime <= 320) &&
          Math.hypot(curClient.x - lastTapPos.x, curClient.y - lastTapPos.y) <= 36;

        if (isDoubleTap && state.cropRect) {
          if (singleTapTimer) {
            clearTimeout(singleTapTimer);
            singleTapTimer = null;
          }
          lastTapTime = 0;
          lastTapPos = null;
          clearCrop();
          if (state.sentences.length === 0) {
            renderHighlightedState(0, 0, 0, false);
          }
          showToast('已取消框選範圍，請點擊「掃描」');
          return;
        }

        lastTapTime = now;
        lastTapPos = curClient;

        if (state.cropRect) {
          if (singleTapTimer) clearTimeout(singleTapTimer);
          singleTapTimer = setTimeout(() => {
            singleTapTimer = null;
            triggerTapPlay(curRel);
          }, 260);
        } else {
          triggerTapPlay(curRel);
        }
      } else if (finishedMode === 'crop') {
        if (!state.cropRect || state.cropRect.w < 0.03 || state.cropRect.h < 0.03) {
          clearCrop();
        } else {
          if (state.sentences.length === 0) {
            renderHighlightedState(0, 0, 0, false);
          }
          showToast('已框選範圍，請點擊「掃描」開始辨識');
        }
      }
    };
    els.canvasStage.addEventListener('pointerup', endPointer);
    els.canvasStage.addEventListener('pointercancel', endPointer);

    // 取消框選、縮放、旋轉與清除
    els.btnClearCrop.addEventListener('click', () => {
      clearCrop();
      closeSettingsDrawer();
      if (state.sentences.length === 0) {
        renderHighlightedState(0, 0, 0, false);
      }
      showToast('已取消框選範圍，請點擊「掃描」');
    });
    els.btnZoomIn.addEventListener('click', () => {
      state.zoom += 0.2;
      applyZoomUI(true);
    });
    els.btnZoomOut.addEventListener('click', () => {
      state.zoom -= 0.2;
      applyZoomUI(true);
    });
    els.btnZoomReset.addEventListener('click', () => {
      state.zoom = 1.0;
      applyZoomUI(true);
    });
    els.zoomViewport.addEventListener('wheel', (e) => {
      if (!state.sourceImage) return;
      e.preventDefault();
      state.zoom += e.deltaY < 0 ? 0.1 : -0.1;
      applyZoomUI(true);
    }, { passive: false });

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
      closeSettingsDrawer();
    });

    // 設定面板內的辨識與顯示控制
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
    els.chkExamEnhance.addEventListener('change', () => {
      state.examEnhance = els.chkExamEnhance.checked;
      savePrefs();
    });
    els.chkAutocorrect.addEventListener('change', () => {
      state.autocorrect = els.chkAutocorrect.checked;
      savePrefs();
      if (state.rawItems.length > 0) {
        applyItemsWithAutocorrect();
      }
    });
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
    if (els.chkCurveTolerance) {
      els.chkCurveTolerance.addEventListener('change', () => {
        state.curveTolerance = els.chkCurveTolerance.checked;
        savePrefs();
      });
    }

    // 操作說明字卡
    const GUIDE_CARDS = [
      {
        title: '拍照或選取圖片',
        text: '點擊下方「拍照」可開啟相機，取景畫面左上角與右下角皆有快門鍵，並附對齊方格線；也可從「設定 → 選取圖片」匯入作業照片或測試範例。',
        tip: '小提示：拍照時盡量讓考卷文字保持清晰與光線均勻，辨識會更準確。'
      },
      {
        title: '手勢縮放與框選範圍（選用）',
        text: '雙指捏合可放大或縮小圖片，單指直接拖曳可移動畫面；若只想唸某一題，請「單指長按約 0.4 秒後再拖曳」框選該區域。',
        tip: '小提示：單指快速點兩下即可取消框選範圍，恢復為整張照片。'
      },
      {
        title: '點擊「掃描」開始辨識',
        text: '確認畫面或框選範圍後，點擊下方「掃描」按鈕才會開始離線辨識文字；辨識期間畫面中央會出現轉圈進度提示。',
        tip: '小提示：辨識完成後，直接單指輕點照片上的文字框就能從該句開始朗讀。'
      },
      {
        title: '朗讀控制與語速調整',
        text: '點擊「朗讀」可切換開始／暫停，畫面上方會以高對比跑馬燈顯示正在唸的句子；點擊「速度」可循環切換 1.0x → 0.7x → 1.2x。',
        tip: '小提示：長句子在唸到文字框中間後會自動向左滑動，方便跟讀每個字。'
      },
      {
        title: '進階設定與歪斜容錯',
        text: '點擊「設定」可切換離線模型、直書／橫書排版、調整螢光筆透明度、手動修正文字，或開啟「歪斜／彎曲容錯（實驗）」處理不平整的紙張。',
        tip: '小提示：遇到歪斜或略微彎曲的書頁時，開啟實驗容錯後再重新掃描即可改善。'
      }
    ];
    let guideIndex = 0;

    function renderGuideCard() {
      const card = GUIDE_CARDS[guideIndex];
      els.guidePageIndicator.textContent = `${guideIndex + 1} / ${GUIDE_CARDS.length}`;
      els.guideStepBadge.textContent = `步驟 ${guideIndex + 1}`;
      els.guideCardTitle.textContent = card.title;
      els.guideCardText.textContent = card.text;
      els.guideCardTip.textContent = card.tip;
      els.btnGuidePrev.disabled = guideIndex === 0;
      els.btnGuideNext.textContent = guideIndex === GUIDE_CARDS.length - 1 ? '完成' : '下一頁';
    }

    function openGuideModal() {
      guideIndex = 0;
      renderGuideCard();
      els.guideModal.classList.remove('hidden');
    }

    function closeGuideModal() {
      els.guideModal.classList.add('hidden');
    }

    if (els.btnGuide) els.btnGuide.addEventListener('click', openGuideModal);
    if (els.btnGuideClose) els.btnGuideClose.addEventListener('click', closeGuideModal);
    if (els.guideBackdrop) els.guideBackdrop.addEventListener('click', closeGuideModal);
    if (els.btnGuidePrev) {
      els.btnGuidePrev.addEventListener('click', () => {
        if (guideIndex > 0) {
          guideIndex -= 1;
          renderGuideCard();
        }
      });
    }
    if (els.btnGuideNext) {
      els.btnGuideNext.addEventListener('click', () => {
        if (guideIndex < GUIDE_CARDS.length - 1) {
          guideIndex += 1;
          renderGuideCard();
        } else {
          closeGuideModal();
        }
      });
    }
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

    // 精細朗讀控制
    els.btnPrev.addEventListener('click', () => tts.prev());
    els.btnNext.addEventListener('click', () => tts.next());
    els.btnStop.addEventListener('click', () => tts.stop());

    const updateRate = (newRate) => {
      const clamped = Math.min(2.0, Math.max(0.5, Math.round(newRate * 10) / 10));
      applyRateUI(clamped);
      tts.setRate(clamped);
      savePrefs();
    };
    els.speedSlider.addEventListener('input', (e) => updateRate(Number(e.target.value)));
    els.selectVoice.addEventListener('change', (e) => tts.setVoice(e.target.value));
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

    // 編輯與複製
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

    // 大字高對比視窗
    const openFocus = () => {
      closeSettingsDrawer();
      els.focusModal.classList.remove('hidden');
      renderHighlightedState(
        tts.currentIndex,
        state.activeHighlight.charStart,
        state.activeHighlight.charLength,
        tts.isPlaying
      );
    };
    const closeFocus = () => {
      els.focusModal.classList.add('hidden');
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
        if (!els.settingsDrawer.classList.contains('hidden')) closeSettingsDrawer();
      }
    });
  }

  loadPrefs();
  tts.setRate(state.rate);
  bindEvents();
  registerOfflineSupport();
})();
