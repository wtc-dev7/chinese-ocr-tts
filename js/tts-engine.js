/**
 * TtsEngine
 * 離線 Web Speech API 朗讀引擎：
 * - 自動中文斷句（避免單句過長）
 * - 即時語速調整（0.5x ~ 2.0x，調整時無縫接續當前句子）
 * - 支援 onboundary 精準字詞高亮 + 行動裝置備援進度估算高亮
 * - 優先挑選本機中文語音（zh-TW / zh-HK / zh-CN）
 */
(function (global) {
  'use strict';

  class TtsEngine {
    constructor(callbacks = {}) {
      this.synth = global.speechSynthesis || null;
      this.callbacks = callbacks;

      this.sentences = [];
      this.currentIndex = 0;
      this.rate = 1.0;
      this.selectedVoiceURI = '';
      this.voices = [];

      this.isPlaying = false;
      this.isPaused = false;
      this._speakToken = 0;
      this._boundaryFired = false;
      this._fallbackTimer = null;
      this._watchdogTimer = null;
      this._chunkGapTimer = null;
      this._currentUtterance = null;
      this._chunks = [];
      this._chunkIndex = 0;

      this._initVoices();
    }

    isSupported() {
      return Boolean(this.synth && typeof global.SpeechSynthesisUtterance !== 'undefined');
    }

    _initVoices() {
      if (!this.synth) return;
      const load = () => {
        const all = this.synth.getVoices() || [];
        const isOnline = Boolean(global.navigator && global.navigator.onLine);

        // 只保留繁體中文／臺灣中文（含港澳繁中）、英文、日文語音
        const filtered = all.filter((v) => {
          const lang = (v.lang || '').toLowerCase();
          const name = (v.name || '').toLowerCase();
          if (lang.startsWith('zh-tw') || lang.startsWith('zh-hk') || lang.includes('hant') ||
              name.includes('taiwan') || name.includes('臺灣') || name.includes('台灣') ||
              name.includes('yating') || name.includes('hanhan') || name.includes('zhiwei') ||
              name.includes('國語')) {
            return true;
          }
          if (lang.startsWith('en') || lang.startsWith('ja')) {
            return true;
          }
          return false;
        });

        // 離線優先 Yating；有網路優先 Google 國語(臺灣)
        const scoreVoice = (v) => {
          const name = (v.name || '').toLowerCase();
          const lang = (v.lang || '').toLowerCase();
          const isZhTw = lang.startsWith('zh-tw') || lang.includes('hant') || name.includes('taiwan') || name.includes('臺灣') || name.includes('台灣');

          if (isOnline && name.includes('google') && (isZhTw || name.includes('國語'))) return 300;
          if (name.includes('yating')) return isOnline ? 250 : 300;
          if (isZhTw) return 150;
          if (lang.startsWith('zh-hk')) return 110;
          if (lang.startsWith('en')) return 60;
          if (lang.startsWith('ja')) return 50;
          return 10;
        };

        this.voices = filtered.sort((a, b) => {
          const diff = scoreVoice(b) - scoreVoice(a);
          if (diff !== 0) return diff;
          if (a.localService !== b.localService) return a.localService ? -1 : 1;
          return (a.name || '').localeCompare(b.name || '');
        });

        // 若目前未手動選過或清單剛載入，套用最佳預設語音
        if (this.voices.length > 0 && (!this.selectedVoiceURI || !this.voices.some((v) => v.voiceURI === this.selectedVoiceURI))) {
          this.selectedVoiceURI = this.voices[0].voiceURI;
        }
        if (this.callbacks.onVoicesChanged) {
          this.callbacks.onVoicesChanged(this.voices, this.selectedVoiceURI);
        }
      };

      load();
      if (typeof this.synth.onvoiceschanged !== 'undefined') {
        this.synth.onvoiceschanged = load;
      }
      // 行動瀏覽器有時需延遲重新抓一次
      setTimeout(load, 400);
    }

    /**
     * 將中文全文切割成自然易讀的句子（單句過長時依逗號再細分，方便高對比視窗顯示）
     */
    static splitSentences(text) {
      if (!text || !text.trim()) return [];
      const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
      const result = [];

      for (const line of lines) {
        // 依句號、問號、驚嘆號、分號切句並保留標點
        const parts = line.match(/[^。！？；!?]+[。！？；!?]*/g) || [line];
        for (const part of parts) {
          const clean = part.trim();
          if (!clean) continue;

          if (clean.length <= 42) {
            result.push(clean);
          } else {
            // 長句再依逗號、頓號分段
            const subParts = clean.match(/[^，、,]+[，、,]*/g) || [clean];
            let buffer = '';
            for (const sub of subParts) {
              if ((buffer + sub).length > 36 && buffer.length > 0) {
                result.push(buffer.trim());
                buffer = sub;
              } else {
                buffer += sub;
              }
            }
            if (buffer.trim()) result.push(buffer.trim());
          }
        }
      }
      return result;
    }

    setText(text) {
      this.stop();
      this.sentences = TtsEngine.splitSentences(text);
      this.currentIndex = 0;
      this._emitState();
      return this.sentences;
    }

    setVoice(voiceURI) {
      this.selectedVoiceURI = voiceURI;
      if (this.isPlaying && !this.isPaused) {
        this.playIndex(this.currentIndex);
      }
    }

    setRate(rate) {
      const clamped = Math.min(2.0, Math.max(0.5, Number(rate) || 1.0));
      this.rate = Math.round(clamped * 10) / 10;
      // 若正在朗讀，立即以新語速重唸目前這一句
      if (this.isPlaying && !this.isPaused) {
        this.playIndex(this.currentIndex);
      }
    }

    play() {
      if (!this.isSupported() || this.sentences.length === 0) return;
      if (this.isPaused) {
        this.resume();
        return;
      }
      if (this.currentIndex >= this.sentences.length) {
        this.currentIndex = 0;
      }
      this.playIndex(this.currentIndex);
    }

    static _normalizeSpoken(text) {
      return text
        .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '$2分之$1')
        .replace(/\\sqrt\{([^{}]+)\}/g, '根號$1')
        .replace(/√(\w+)/g, '根號$1')
        .replace(/×/g, '乘以')
        .replace(/÷/g, '除以')
        .replace(/²/g, '平方')
        .replace(/³/g, '立方');
    }

    /**
     * 使用瀏覽器內建 Intl.Segmenter 進行中文詞彙斷詞，避免在二字／多字詞中間硬切
     */
    static _segmentWords(text) {
      if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
        try {
          const segmenter = new Intl.Segmenter('zh-TW', { granularity: 'word' });
          const segments = [];
          for (const item of segmenter.segment(text)) {
            if (item.segment) segments.push(item.segment);
          }
          if (segments.length > 0) return segments;
        } catch (_) {}
      }
      return Array.from(text);
    }

    /**
     * 將單句依自然詞界切分為 ≤28 字的片段送入 Web Speech API：
     * 1. 絕不切在二字／多字語詞中間
     * 2. 優先在標點符號或語氣助詞／連接詞邊界斷開，聽起來更自然
     */
    static _buildChunks(text) {
      const MAX_CHUNK = 28;
      const MIN_PREFER_BREAK = 12;
      if (text.length <= MAX_CHUNK) {
        return [{ origStart: 0, origLen: text.length, spoken: TtsEngine._normalizeSpoken(text) }];
      }

      const words = TtsEngine._segmentWords(text);
      const chunks = [];
      let buf = '';
      let bufStart = 0;
      let cursor = 0;
      let lastPunctIdx = -1;
      let lastGoodBreakIdx = -1;
      const punctRe = /[，、,；;：:。！？!?]$/;
      const softBreakWords = new Set(['的', '了', '在', '是', '和', '與', '或', '而', '但', '卻', '就', '都', '也', '把', '被', '讓', '給', '為', '對', '從', '到', '因為', '所以', '如果', '但是', '而且', '以及']);

      const pushChunk = (str, start) => {
        if (!str) return;
        chunks.push({
          origStart: start,
          origLen: str.length,
          spoken: TtsEngine._normalizeSpoken(str)
        });
      };

      for (let i = 0; i < words.length; i++) {
        const w = words[i];
        if (buf.length > 0 && buf.length + w.length > MAX_CHUNK) {
          let splitAt = -1;
          if (lastPunctIdx >= MIN_PREFER_BREAK) {
            splitAt = lastPunctIdx;
          } else if (lastGoodBreakIdx >= MIN_PREFER_BREAK) {
            splitAt = lastGoodBreakIdx;
          }

          if (splitAt > 0 && splitAt < buf.length) {
            const head = buf.slice(0, splitAt);
            const tail = buf.slice(splitAt);
            pushChunk(head, bufStart);
            bufStart += head.length;
            buf = tail + w;
          } else {
            pushChunk(buf, bufStart);
            bufStart = cursor;
            buf = w;
          }
          lastPunctIdx = -1;
          lastGoodBreakIdx = -1;
        } else {
          buf += w;
        }

        cursor += w.length;
        if (punctRe.test(buf)) {
          lastPunctIdx = buf.length;
        } else if (softBreakWords.has(w) || /\s$/.test(w)) {
          lastGoodBreakIdx = buf.length;
        }
      }

      if (buf.length > 0) {
        pushChunk(buf, bufStart);
      }
      return chunks;
    }

    playIndex(index) {
      if (!this.isSupported() || this.sentences.length === 0) return;
      const safeIndex = Math.max(0, Math.min(this.sentences.length - 1, index));

      this._clearTimers();
      this._speakToken++;
      const token = this._speakToken;

      try {
        this.synth.cancel();
      } catch (_) {}

      this.currentIndex = safeIndex;
      this.isPlaying = true;
      this.isPaused = false;

      const text = this.sentences[safeIndex];
      this._chunks = TtsEngine._buildChunks(text);
      this._chunkIndex = 0;

      this._emitState();
      this._emitProgress(safeIndex, 0, Math.min(2, text.length));
      this._speakChunk(token, safeIndex, 0);
    }

    _speakChunk(token, sentenceIndex, chunkIndex) {
      if (token !== this._speakToken || !this.isPlaying) return;
      const chunk = this._chunks[chunkIndex];
      if (!chunk) return;

      this._clearTimers();
      this._chunkIndex = chunkIndex;
      this._boundaryFired = false;

      const utterance = new SpeechSynthesisUtterance(chunk.spoken);
      utterance.rate = this.rate;
      utterance.lang = 'zh-TW';
      this._currentUtterance = utterance;

      const voice = this.voices.find((v) => v.voiceURI === this.selectedVoiceURI);
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang || 'zh-TW';
      }

      let finished = false;
      const finishChunk = () => {
        if (finished || token !== this._speakToken || this.isPaused || !this.isPlaying) return;
        finished = true;
        this._clearTimers();
        this._currentUtterance = null;
        if (chunkIndex + 1 < this._chunks.length) {
          // 保留短暫呼吸間隔，避免語音引擎在段落銜接時吞掉下段開頭或上段結尾的字
          this._chunkGapTimer = setTimeout(() => {
            this._chunkGapTimer = null;
            if (token !== this._speakToken || this.isPaused || !this.isPlaying) return;
            this._speakChunk(token, sentenceIndex, chunkIndex + 1);
          }, 70);
        } else if (sentenceIndex + 1 < this.sentences.length) {
          this._chunkGapTimer = setTimeout(() => {
            this._chunkGapTimer = null;
            if (token !== this._speakToken || this.isPaused || !this.isPlaying) return;
            this.playIndex(sentenceIndex + 1);
          }, 90);
        } else {
          this.isPlaying = false;
          this.isPaused = false;
          this._emitState();
          if (this.callbacks.onComplete) this.callbacks.onComplete();
        }
      };

      utterance.onstart = () => {
        if (token !== this._speakToken) return;
        this._emitProgress(sentenceIndex, chunk.origStart, Math.min(2, chunk.origLen));
        this._startFallbackHighlight(token, sentenceIndex, chunk.origStart, chunk.origLen);
        this._startWatchdog(token, chunk.spoken.length, finishChunk, false);
      };

      utterance.onboundary = (event) => {
        if (token !== this._speakToken) return;
        this._boundaryFired = true;
        this._clearFallbackTimer();
        const localStart = typeof event.charIndex === 'number' ? Math.min(chunk.origLen - 1, event.charIndex) : 0;
        const len = typeof event.charLength === 'number' && event.charLength > 0
          ? event.charLength
          : Math.min(3, Math.max(1, chunk.origLen - localStart));
        this._emitProgress(sentenceIndex, chunk.origStart + localStart, len);
      };

      utterance.onend = finishChunk;

      utterance.onerror = (err) => {
        if (token !== this._speakToken) return;
        // 'interrupted' 與 'canceled' 屬於手動切換句子或調整語速時的正常中斷
        if (err && (err.error === 'interrupted' || err.error === 'canceled')) {
          return;
        }
        this._clearTimers();
        this._currentUtterance = null;
        this.isPlaying = false;
        this.isPaused = false;
        this._emitState();
        if (this.callbacks.onError) {
          this.callbacks.onError('朗讀發生錯誤，請確認裝置已啟用語音功能。');
        }
      };

      // 先設定較寬鬆的啟動逾時，onstart 觸發後再依實際字數計算朗讀上限，避免提早切斷尾音
      this._startWatchdog(token, chunk.spoken.length, finishChunk, true);
      this.synth.speak(utterance);
    }

    pause() {
      if (!this.isPlaying || this.isPaused) return;
      this._clearTimers();
      this.isPaused = true;
      try {
        this.synth.pause();
      } catch (_) {}
      this._emitState();
    }

    resume() {
      if (!this.isPlaying || !this.isPaused) return;
      this.isPaused = false;
      try {
        this.synth.resume();
      } catch (_) {
        this._speakChunk(this._speakToken, this.currentIndex, this._chunkIndex);
        this._emitState();
        return;
      }
      if (!this.synth.speaking) {
        this._speakChunk(this._speakToken, this.currentIndex, this._chunkIndex);
      }
      this._emitState();
    }

    togglePlayPause() {
      if (!this.isPlaying) {
        this.play();
      } else if (this.isPaused) {
        this.resume();
      } else {
        this.pause();
      }
    }

    stop() {
      this._clearTimers();
      this._speakToken++;
      if (this.synth) {
        try {
          this.synth.cancel();
        } catch (_) {}
      }
      this.isPlaying = false;
      this.isPaused = false;
      this._emitState();
    }

    prev() {
      if (this.sentences.length === 0) return;
      const target = Math.max(0, this.currentIndex - 1);
      this.playIndex(target);
    }

    next() {
      if (this.sentences.length === 0) return;
      const target = Math.min(this.sentences.length - 1, this.currentIndex + 1);
      this.playIndex(target);
    }

    /**
     * 部分行動瀏覽器朗讀中文時不會觸發 onboundary，使用依語速校準的平滑進度估算作為備援
     */
    _startFallbackHighlight(token, sentenceIndex, origStart, origLen) {
      this._clearFallbackTimer();
      if (origLen <= 1) return;

      const msPerChar = 235 / this.rate;
      const startTime = performance.now();

      this._fallbackTimer = setInterval(() => {
        if (token !== this._speakToken || this._boundaryFired || this.isPaused || !this.isPlaying) {
          this._clearFallbackTimer();
          return;
        }
        const elapsed = performance.now() - startTime;
        const localIdx = Math.min(origLen - 1, Math.floor(elapsed / msPerChar));
        const chunkLen = Math.min(3, origLen - localIdx);
        this._emitProgress(sentenceIndex, origStart + localIdx, chunkLen);
      }, 120);
    }

    _clearFallbackTimer() {
      if (this._fallbackTimer) {
        clearInterval(this._fallbackTimer);
        this._fallbackTimer = null;
      }
    }

    /**
     * 若瀏覽器語音引擎未觸發 onend（例如部分 iOS/Android 裝置），於合理超時後自動接續下一段，避免卡死
     */
    _startWatchdog(token, spokenLen, onTimeout, isStartup = false) {
      if (this._watchdogTimer) clearTimeout(this._watchdogTimer);
      const expectedMs = isStartup
        ? Math.max(8500, (spokenLen * (380 / this.rate)) + 8000)
        : Math.max(4500, (spokenLen * (380 / this.rate)) + 6500);
      this._watchdogTimer = setTimeout(() => {
        if (token !== this._speakToken || this.isPaused || !this.isPlaying) return;
        try {
          this.synth.cancel();
        } catch (_) {}
        onTimeout();
      }, expectedMs);
    }

    _clearTimers() {
      this._clearFallbackTimer();
      if (this._watchdogTimer) {
        clearTimeout(this._watchdogTimer);
        this._watchdogTimer = null;
      }
      if (this._chunkGapTimer) {
        clearTimeout(this._chunkGapTimer);
        this._chunkGapTimer = null;
      }
    }

    _emitState() {
      if (this.callbacks.onStateChange) {
        this.callbacks.onStateChange({
          isPlaying: this.isPlaying,
          isPaused: this.isPaused,
          currentIndex: this.currentIndex,
          total: this.sentences.length
        });
      }
    }

    _emitProgress(sentenceIndex, charStart, charLength) {
      if (this.callbacks.onProgress) {
        this.callbacks.onProgress({
          sentenceIndex,
          charStart,
          charLength
        });
      }
    }
  }

  global.TtsEngine = TtsEngine;
})(window);
