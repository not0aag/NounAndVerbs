import { ACHIEVEMENTS, evaluateAchievements } from '../engine/achievements';
import { AudioBus, speakHindi } from '../engine/audio';
import { loadCatalog, maxLevel } from '../engine/catalog';
import { todayKey } from '../engine/rng';
import { levelFromXp, xpForRun, xpIntoLevel } from '../engine/scoring';
import {
  applyAnswer,
  continueSession,
  createSession,
  duelWinner,
  remainingMs,
  shareDailyResult,
  tickTimeout,
  useHint,
  type SessionState,
} from '../engine/session';
import { dueCards, upsertHit, upsertMiss } from '../engine/srs';
import {
  applyStreak,
  exportProgress,
  importProgress,
  loadProgress,
  pushLeaderboard,
  recordHighScore,
  saveProgress,
} from '../engine/storage';
import type { GameMode, PartOfSpeech, PlayerProgress, Screen, WordCatalog } from '../types';

const MODE_COPY: Record<GameMode, { title: string; detail: string }> = {
  classic: { title: 'Classic Quiz', detail: 'The original Learn Hindi Words run: 3 lives, hints, level up every 5.' },
  arcade: { title: 'Arcade Run', detail: 'Escalating timers, combos, and boss rounds.' },
  timeAttack: { title: 'Time Attack', detail: 'Score as many correct answers as you can in 60 seconds.' },
  survival: { title: 'Endless Survival', detail: 'One life. The clock keeps shrinking.' },
  duel: { title: '2-Player Duel', detail: 'Same keyboard: A/D versus ←/→, alternating words.' },
  daily: { title: 'Daily Challenge', detail: 'Ten date-seeded words. Share your grid.' },
  learn: { title: 'Learn Cards', detail: 'Flip flashcards, hear pronunciation, then classify.' },
  review: { title: 'Review Deck', detail: 'Leitner spaced repetition for missed words.' },
};

export async function startApp(): Promise<void> {
  const root = document.querySelector<HTMLElement>('#app');
  const live = document.querySelector<HTMLElement>('#live');
  if (!root || !live) return;

  const catalog = await loadCatalog();
  const app = new TrainerApp(root, live, catalog);
  app.mount();
}

class TrainerApp {
  private screen: Screen = 'home';
  private progress: PlayerProgress;
  private session: SessionState | null = null;
  private audio: AudioBus;
  private timer: number | null = null;
  private helpOpen = false;
  private learnFlipped = false;
  private lastShare = '';
  private touchStartX = 0;

  constructor(
    private readonly root: HTMLElement,
    private readonly live: HTMLElement,
    private readonly catalog: WordCatalog,
  ) {
    this.progress = loadProgress();
    this.audio = new AudioBus(this.progress.settings);
    this.applyMotionPreference();
  }

  mount(): void {
    this.paintGlyphs();
    this.render();
    window.addEventListener('keydown', (event) => this.onKey(event));
  }

  private syncBodyState(): void {
    document.body.classList.toggle('playing', this.screen === 'play' || this.screen === 'learn');
  }

  private persist(): void {
    saveProgress(this.progress);
  }

  private applyMotionPreference(): void {
    const reduced = this.progress.settings.reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.body.classList.toggle('reduce-motion', reduced);
  }

  private announce(message: string): void {
    this.live.textContent = message;
  }

  private paintGlyphs(): void {
    const layer = document.querySelector('.bg-glyphs');
    if (!layer) return;
    const glyphs = ['अ', 'आ', 'क', 'म', 'न', 'व', 'सं', 'धा', 'ना', 'क्रिया'];
    layer.innerHTML = glyphs
      .map((glyph, index) => {
        const left = 6 + index * 9;
        const delay = index * 1.4;
        return `<span style="left:${left}%;animation-delay:${delay}s">${glyph}</span>`;
      })
      .join('');
  }

  private render(): void {
    this.syncBodyState();
    this.root.innerHTML = `
      ${this.renderTopbar()}
      ${this.screen === 'home' ? this.renderHome() : ''}
      ${this.screen === 'play' || this.screen === 'learn' ? this.renderPlay() : ''}
      ${this.screen === 'results' ? this.renderResults() : ''}
      ${this.screen === 'leaderboard' ? this.renderLeaderboard() : ''}
      ${this.screen === 'achievements' ? this.renderAchievements() : ''}
      ${this.screen === 'settings' ? this.renderSettings() : ''}
      ${this.screen === 'progress' ? this.renderProgress() : ''}
      ${this.renderHelp()}
    `;
    this.bind();
    if (this.session?.awaitingContinue) {
      this.root.querySelector('.feedback')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  private renderTopbar(): string {
    const xp = xpIntoLevel(this.progress.xp);
    return `
      <header class="topbar">
        <div class="brand">
          <h1>Noun & Verbs Arena</h1>
          <p>Learn Hindi Words · संज्ञा और क्रिया</p>
        </div>
        <div class="hud">
          <div class="pill"><span>Rank</span><strong>${levelFromXp(this.progress.xp)}</strong></div>
          <div class="pill"><span>XP</span><strong>${this.progress.xp}</strong></div>
          <div class="pill"><span>Streak</span><strong>${this.progress.streak}d</strong></div>
          <div class="pill"><span>Level XP</span><strong>${xp.current}/${xp.needed}</strong></div>
        </div>
      </header>
    `;
  }

  private renderHome(): string {
    const due = dueCards(this.progress.srs).length;
    return `
      <section class="hero">
        <div class="panel">
          <h2>Choose a battle or a study deck</h2>
          <p>Classify each Hindi word as a noun (संज्ञा) or a verb (क्रिया). Original classroom photos and sounds stay in the classic run; arcade modes add timers, combos, and local duels.</p>
          <div class="mode-grid">
            ${(Object.keys(MODE_COPY) as GameMode[])
              .map(
                (mode) => `
              <button class="mode-card" data-start="${mode}">
                <strong>${MODE_COPY[mode].title}</strong>
                <small>${MODE_COPY[mode].detail}</small>
              </button>`,
              )
              .join('')}
          </div>
        </div>
        <aside class="panel">
          <h3>Today</h3>
          <div class="stat-grid">
            <div class="stat-card pill"><span>Due reviews</span><strong>${due}</strong></div>
            <div class="stat-card pill"><span>Classic best</span><strong>${this.progress.highScores.classic ?? 0}</strong></div>
            <div class="stat-card pill"><span>Accuracy</span><strong>${this.accuracy()}%</strong></div>
          </div>
          <div class="footer-nav">
            <button class="btn-ghost" data-screen="progress">Progress</button>
            <button class="btn-ghost" data-screen="leaderboard">Leaderboard</button>
            <button class="btn-ghost" data-screen="achievements">Achievements</button>
            <button class="btn-ghost" data-screen="settings">Settings</button>
            <button class="btn-ghost" data-help="open">How to play</button>
          </div>
        </aside>
      </section>
    `;
  }

  private renderPlay(): string {
    const session = this.session;
    if (!session?.current) return `<div class="panel"><p>No word loaded.</p></div>`;
    const word = session.current;
    const remaining = remainingMs(session);
    const limit = session.timeLimitMs ?? 1;
    const pct = session.deadline ? Math.round((remaining / (session.mode === 'timeAttack' ? 60_000 : limit)) * 100) : 100;
    const hearts = session.lives < 10 ? '♥'.repeat(Math.max(0, session.lives)) + '♡'.repeat(Math.max(0, 3 - session.lives)) : '';
    const result = session.lastResult;
    const showLearn = session.mode === 'learn' || session.mode === 'review';
    return `
      <section class="play-layout">
        <div class="hud-row">
          <button class="btn-ghost" data-screen="home">← Modes</button>
          <div class="hud">
            <div class="pill"><span>Mode</span><strong>${MODE_COPY[session.mode].title}</strong></div>
            <div class="pill"><span>Score</span><strong>${session.score}</strong></div>
            <div class="pill"><span>Combo</span><strong>x${session.combo}</strong></div>
            <div class="pill"><span>Level</span><strong>${session.level}/${maxLevel(this.catalog)}</strong></div>
            ${session.duel ? `<div class="pill"><span>P1 / P2</span><strong>${session.duel.scores[0]} · ${session.duel.scores[1]}</strong></div>` : ''}
          </div>
          <div class="hearts" aria-label="${session.lives} lives">${hearts}</div>
        </div>
        ${
          session.deadline
            ? `<div class="progress-track" aria-label="Timer"><div class="progress-fill" style="width:${pct}%"></div></div>`
            : `<div class="progress-track"><div class="progress-fill" style="width:${Math.min(100, (session.correct % 5) * 20)}%"></div></div>`
        }
        <article class="word-card ${session.awaitingContinue ? (result?.correct ? 'pulse' : 'shake') : 'drop-in'}" id="word-card">
          ${session.combo >= 3 && result?.correct ? `<div class="combo-pop">x${session.combo} COMBO!</div>` : ''}
          ${session.boss ? `<div class="combo-pop">BOSS ROUND</div>` : ''}
          <div class="image-wrap">
            ${
              word.image
                ? `<img src="${word.image}" alt="Illustration for ${word.english}" />`
                : `<div class="glyph-fallback" aria-hidden="true">${word.word.slice(0, 1)}</div>`
            }
          </div>
          <div class="word-body ${showLearn ? 'learn-flip' : ''}" data-flip="${showLearn ? '1' : '0'}">
            <h2 class="hindi-word">${word.word}</h2>
            ${this.progress.settings.showTransliteration ? `<p class="translit">${word.transliteration}</p>` : ''}
            ${session.hintUsed || (showLearn && this.learnFlipped) ? `<p class="hint-line">${word.english}</p>` : ''}
            ${showLearn && this.learnFlipped ? `<p class="example">${word.example}<small>${word.exampleEn}</small></p>` : ''}
          </div>
        </article>
        ${
          session.awaitingContinue && result
            ? `<div class="feedback ${result.correct ? 'ok' : 'bad'}" role="status">
                <h3>${result.correct ? 'Correct!' : result.chosen ? 'Not quite' : 'Time up'}</h3>
                <p><strong>${word.word}</strong> is a ${word.type}. ${word.explanation}</p>
                <p class="example">${word.example}<small>${word.exampleEn}</small></p>
                ${word.posNote ? `<p>${word.posNote}</p>` : ''}
                <button data-continue="1">Continue</button>
              </div>`
            : `
              <div class="key-hints">
                ${
                  session.mode === 'duel'
                    ? `<span>Player ${session.duel?.turn}: ${session.duel?.turn === 1 ? 'A noun · D verb' : '← noun · → verb'}</span>`
                    : `<span><span class="key">N</span> Noun</span><span><span class="key">V</span> Verb</span><span><span class="key">H</span> Hint</span><span><span class="key">P</span> Hear</span>`
                }
              </div>
              <div class="controls">
                <button class="btn-noun" data-answer="noun">Noun · संज्ञा</button>
                <button class="btn-verb" data-answer="verb">Verb · क्रिया</button>
                <button class="btn-hint" data-hint="1">Hint</button>
                <button class="btn-ghost" data-speak="1">Pronounce</button>
              </div>`
        }
      </section>
    `;
  }

  private renderResults(): string {
    const session = this.session;
    if (!session) return '';
    const misses = session.history.filter((row) => !row.correct);
    const winner = duelWinner(session);
    return `
      <section class="panel">
        <h2>${session.won ? 'Run complete' : 'Run over'}</h2>
        ${session.mode === 'duel' ? `<p>${winner ? `Player ${winner} wins.` : 'The duel is a draw.'}</p>` : ''}
        <div class="stat-grid">
          <div class="pill"><span>Score</span><strong>${session.score}</strong></div>
          <div class="pill"><span>Correct</span><strong>${session.correct}/${session.answered}</strong></div>
          <div class="pill"><span>Best combo</span><strong>x${session.bestCombo}</strong></div>
          <div class="pill"><span>Level</span><strong>${session.level}</strong></div>
        </div>
        ${session.mode === 'daily' ? `<p><button class="btn-ghost" data-share="1">Copy share grid</button></p><pre>${this.lastShare}</pre>` : ''}
        <h3>Review mistakes</h3>
        ${
          misses.length === 0
            ? '<p>Clean sheet — every word landed.</p>'
            : `<ul>${misses
                .map((row) => {
                  const word = this.catalog.words.find((item) => item.id === row.wordId);
                  return `<li><strong>${row.word}</strong> is a ${row.expected}. ${word?.explanation ?? ''}</li>`;
                })
                .join('')}</ul>`
        }
        <div class="row-actions">
          <label>Initials <input id="initials" maxlength="3" value="YOU" /></label>
          <button data-save-score="1">Save score</button>
          <button class="btn-ghost" data-start="${session.mode}">Play again</button>
          <button class="btn-ghost" data-screen="home">Home</button>
        </div>
        <div id="confetti"></div>
      </section>
    `;
  }

  private renderLeaderboard(): string {
    const rows = this.progress.leaderboard
      .map((row, index) => `<tr><td>${index + 1}</td><td>${row.initials}</td><td>${row.mode}</td><td>${row.score}</td><td>${row.date}</td></tr>`)
      .join('');
    return `
      <section class="panel">
        <h2>Local leaderboard</h2>
        <table class="leader-table"><thead><tr><th>#</th><th>Name</th><th>Mode</th><th>Score</th><th>Date</th></tr></thead><tbody>${rows || '<tr><td colspan="5">No scores yet.</td></tr>'}</tbody></table>
        <button class="btn-ghost" data-screen="home">Home</button>
      </section>
    `;
  }

  private renderAchievements(): string {
    return `
      <section class="panel">
        <h2>Achievements</h2>
        <ul class="achieve-list">
          ${ACHIEVEMENTS.map((item) => {
            const unlocked = this.progress.achievements.includes(item.id);
            return `<li class="${unlocked ? '' : 'locked'}"><strong>${item.title}</strong> — ${item.detail}</li>`;
          }).join('')}
        </ul>
        <button class="btn-ghost" data-screen="home">Home</button>
      </section>
    `;
  }

  private renderProgress(): string {
    return `
      <section class="panel">
        <h2>Progress</h2>
        <p>Answered ${this.progress.stats.answered} · Correct ${this.progress.stats.correct} · Reviews ${this.progress.stats.reviews}</p>
        <div class="progress-track"><div class="progress-fill" style="width:${Math.min(100, xpIntoLevel(this.progress.xp).current / Math.max(1, xpIntoLevel(this.progress.xp).needed) * 100)}%"></div></div>
        <h3>High scores</h3>
        <ul>${(Object.keys(MODE_COPY) as GameMode[]).map((mode) => `<li>${MODE_COPY[mode].title}: ${this.progress.highScores[mode] ?? 0}</li>`).join('')}</ul>
        <button class="btn-ghost" data-screen="home">Home</button>
      </section>
    `;
  }

  private renderSettings(): string {
    const s = this.progress.settings;
    return `
      <section class="panel">
        <h2>Settings</h2>
        <p><label><input type="checkbox" data-setting="sound" ${s.sound ? 'checked' : ''}/> Sound effects</label></p>
        <p><label><input type="checkbox" data-setting="music" ${s.music ? 'checked' : ''}/> Soft music pulse</label></p>
        <p><label><input type="checkbox" data-setting="reducedMotion" ${s.reducedMotion ? 'checked' : ''}/> Reduced motion</label></p>
        <p><label><input type="checkbox" data-setting="showTransliteration" ${s.showTransliteration ? 'checked' : ''}/> Show transliteration</label></p>
        <p><label>Volume <input type="range" min="0" max="1" step="0.05" data-volume="1" value="${s.volume}" /></label></p>
        <div class="row-actions">
          <button data-export="1">Export progress</button>
          <label class="btn-ghost">Import <input id="import-file" type="file" accept="application/json" hidden /></label>
        </div>
        <button class="btn-ghost" data-screen="home">Home</button>
      </section>
    `;
  }

  private renderHelp(): string {
    return `
      <div class="modal ${this.helpOpen ? 'open' : ''}" id="help-modal" role="dialog" aria-modal="true" aria-labelledby="help-title">
        <div class="modal-card">
          <h2 id="help-title">How to play</h2>
          <ul>
            <li>Press <span class="key">N</span> or tap Noun for संज्ञा.</li>
            <li>Press <span class="key">V</span> or tap Verb for क्रिया.</li>
            <li>Press <span class="key">H</span> for the English hint. Classic mode spends a life, except on the last life.</li>
            <li>Swipe left for noun and right for verb on a phone.</li>
            <li>Duel: Player 1 uses A/D, Player 2 uses arrow keys.</li>
            <li>Missed words enter the Review deck for spaced repetition.</li>
          </ul>
          <button data-help="close">Got it</button>
        </div>
      </div>
    `;
  }

  private bind(): void {
    this.root.querySelectorAll<HTMLElement>('[data-start]').forEach((el) => {
      el.addEventListener('click', () => this.startMode(el.dataset.start as GameMode));
    });
    this.root.querySelectorAll<HTMLElement>('[data-screen]').forEach((el) => {
      el.addEventListener('click', () => {
        this.stopTimer();
        this.screen = el.dataset.screen as Screen;
        this.render();
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-answer]').forEach((el) => {
      el.addEventListener('click', () => this.answer(el.dataset.answer as PartOfSpeech));
    });
    this.root.querySelector('[data-hint]')?.addEventListener('click', () => this.hint());
    this.root.querySelector('[data-speak]')?.addEventListener('click', () => {
      if (this.session?.current) speakHindi(this.session.current.word);
    });
    this.root.querySelector('[data-continue]')?.addEventListener('click', () => this.continueRound());
    this.root.querySelector('[data-help="open"]')?.addEventListener('click', () => {
      this.helpOpen = true;
      this.render();
    });
    this.root.querySelector('[data-help="close"]')?.addEventListener('click', () => {
      this.helpOpen = false;
      this.render();
    });
    this.root.querySelector('[data-save-score]')?.addEventListener('click', () => this.saveScore());
    this.root.querySelector('[data-share]')?.addEventListener('click', () => {
      void navigator.clipboard?.writeText(this.lastShare);
      this.announce('Daily result copied');
    });
    this.root.querySelector('[data-export]')?.addEventListener('click', () => {
      const blob = new Blob([exportProgress(this.progress)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'noun-and-verbs-progress.json';
      link.click();
      URL.revokeObjectURL(url);
    });
    this.root.querySelector('#import-file')?.addEventListener('change', (event) => {
      const file = (event.target as HTMLInputElement).files?.[0];
      if (!file) return;
      void file.text().then((text) => {
        this.progress = importProgress(text);
        this.persist();
        this.render();
      });
    });
    this.root.querySelectorAll<HTMLInputElement>('[data-setting]').forEach((input) => {
      input.addEventListener('change', () => {
        const key = input.dataset.setting as keyof PlayerProgress['settings'];
        this.progress = {
          ...this.progress,
          settings: { ...this.progress.settings, [key]: input.checked },
        };
        this.audio.update(this.progress.settings);
        this.applyMotionPreference();
        this.persist();
      });
    });
    this.root.querySelector<HTMLInputElement>('[data-volume]')?.addEventListener('input', (event) => {
      const volume = Number((event.target as HTMLInputElement).value);
      this.progress = { ...this.progress, settings: { ...this.progress.settings, volume } };
      this.audio.update(this.progress.settings);
      this.persist();
    });
    this.root.querySelector('[data-flip="1"]')?.addEventListener('click', () => {
      this.learnFlipped = !this.learnFlipped;
      this.render();
    });
    const card = this.root.querySelector('#word-card');
    card?.addEventListener('touchstart', (event) => {
      this.touchStartX = (event as TouchEvent).changedTouches[0]?.clientX ?? 0;
    }, { passive: true });
    card?.addEventListener('touchend', (event) => {
      const endX = (event as TouchEvent).changedTouches[0]?.clientX ?? 0;
      const delta = endX - this.touchStartX;
      if (Math.abs(delta) < 50) return;
      this.answer(delta < 0 ? 'noun' : 'verb');
    });
    if (this.session?.won && this.screen === 'results') this.burstConfetti();
  }

  private startMode(mode: GameMode): void {
    const reviewIds = dueCards(this.progress.srs).map((card) => card.wordId);
    this.session = createSession({
      mode,
      catalog: this.catalog,
      reviewIds,
      dateKey: todayKey(),
    });
    this.learnFlipped = false;
    this.screen = mode === 'learn' || mode === 'review' ? 'learn' : 'play';
    this.progress = applyStreak(this.progress, todayKey());
    this.persist();
    this.audio.play('hint');
    this.startTimer();
    this.render();
    this.announce(`${MODE_COPY[mode].title} started`);
  }

  private answer(choice: PartOfSpeech): void {
    if (!this.session || this.session.over || this.session.awaitingContinue) return;
    this.session = applyAnswer(this.session, choice);
    const result = this.session.lastResult;
    if (!result) return;
    this.audio.play(result.correct ? (this.session.combo >= 3 ? 'combo' : 'correct') : 'wrong');
    this.progress = {
      ...this.progress,
      stats: {
        ...this.progress.stats,
        answered: this.progress.stats.answered + 1,
        correct: this.progress.stats.correct + (result.correct ? 1 : 0),
        bestCombo: Math.max(this.progress.stats.bestCombo, this.session.bestCombo),
        reviews: this.progress.stats.reviews + (this.session.mode === 'review' ? 1 : 0),
      },
      srs: result.correct ? upsertHit(this.progress.srs, result.wordId) : upsertMiss(this.progress.srs, result.wordId),
    };
    this.persist();
    this.announce(result.correct ? 'Correct' : `${result.word} is a ${result.expected}`);
    if (this.session.over) this.finishRun();
    else this.render();
  }

  private hint(): void {
    if (!this.session) return;
    if (this.session.mode === 'classic' && this.session.lives <= 1) {
      this.announce('Hint is locked on your last life');
      return;
    }
    this.session = useHint(this.session);
    this.audio.play('hint');
    if (this.session.over) this.finishRun();
    else this.render();
  }

  private continueRound(): void {
    if (!this.session) return;
    this.session = continueSession(this.session);
    this.learnFlipped = false;
    if (this.session.over) this.finishRun();
    else {
      if (this.session.level > 1 && this.session.correct % 5 === 0) this.audio.play('levelUp');
      this.render();
    }
  }

  private finishRun(): void {
    if (!this.session) return;
    this.stopTimer();
    const gained = xpForRun(this.session.score, this.session.correct, this.session.mode);
    this.progress = {
      ...this.progress,
      xp: this.progress.xp + gained,
    };
    this.progress = recordHighScore(this.progress, this.session.mode, this.session.score);
    if (this.session.mode === 'daily') {
      const key = todayKey();
      this.progress = {
        ...this.progress,
        dailyBest: {
          ...this.progress.dailyBest,
          [key]: Math.max(this.progress.dailyBest[key] ?? 0, this.session.score),
        },
      };
      this.lastShare = shareDailyResult(this.session, key);
    }
    this.progress = evaluateAchievements(this.progress, {
      mode: this.session.mode,
      combo: this.session.bestCombo,
      won: this.session.won,
      mistakes: this.session.mistakes,
      daily: this.session.mode === 'daily',
      duelWin: this.session.mode === 'duel' && duelWinner(this.session) !== 0,
    });
    this.persist();
    this.audio.play(this.session.won ? 'levelUp' : 'gameOver');
    this.screen = 'results';
    this.render();
  }

  private saveScore(): void {
    if (!this.session) return;
    const initials = (this.root.querySelector<HTMLInputElement>('#initials')?.value || 'YOU').slice(0, 3).toUpperCase();
    this.progress = pushLeaderboard(this.progress, {
      initials,
      score: this.session.score,
      mode: this.session.mode,
      date: todayKey(),
    });
    this.persist();
    this.screen = 'leaderboard';
    this.render();
  }

  private startTimer(): void {
    this.stopTimer();
    this.timer = window.setInterval(() => {
      if (!this.session || this.session.over || this.session.awaitingContinue) return;
      const next = tickTimeout(this.session);
      if (next !== this.session) {
        this.session = next;
        if (this.session.lastResult && !this.session.lastResult.correct) this.audio.play('wrong');
        if (this.session.over) this.finishRun();
        else this.render();
      } else if (this.session.deadline) {
        const fill = this.root.querySelector<HTMLElement>('.progress-fill');
        if (fill && this.session.timeLimitMs) {
          const total = this.session.mode === 'timeAttack' ? 60_000 : this.session.timeLimitMs;
          fill.style.width = `${Math.round((remainingMs(this.session) / total) * 100)}%`;
        }
      }
    }, 120);
  }

  private stopTimer(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  private onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.helpOpen) {
      this.helpOpen = false;
      this.render();
      return;
    }
    if (this.helpOpen) return;
    if (this.screen !== 'play' && this.screen !== 'learn') return;
    if (!this.session) return;
    if (this.session.awaitingContinue && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      this.continueRound();
      return;
    }
    const key = event.key.toLowerCase();
    if (this.session.mode === 'duel') {
      if (this.session.duel?.turn === 1) {
        if (key === 'a') this.answer('noun');
        if (key === 'd') this.answer('verb');
      } else {
        if (event.key === 'ArrowLeft') this.answer('noun');
        if (event.key === 'ArrowRight') this.answer('verb');
      }
      return;
    }
    if (key === 'n' || event.key === 'ArrowLeft') this.answer('noun');
    if (key === 'v' || event.key === 'ArrowRight') this.answer('verb');
    if (key === 'h') this.hint();
    if (key === 'p' && this.session.current) speakHindi(this.session.current.word);
  }

  private accuracy(): number {
    if (this.progress.stats.answered === 0) return 0;
    return Math.round((this.progress.stats.correct / this.progress.stats.answered) * 100);
  }

  private burstConfetti(): void {
    const host = this.root.querySelector('#confetti');
    if (!host || this.progress.settings.reducedMotion) return;
    host.innerHTML = Array.from({ length: 40 }, (_, index) => {
      const left = Math.round(Math.random() * 100);
      const delay = (Math.random() * 0.8).toFixed(2);
      const color = index % 2 === 0 ? '#4CAF50' : '#3498db';
      return `<span class="confetti" style="--left-pos:${left}%;--fall-delay:${delay}s;background:${color}"></span>`;
    }).join('');
  }
}
