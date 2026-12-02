import { money } from '../utils/math.js';
import { t, getLang } from '../i18n/i18n.js';
import { reputationLabel } from '../systems/Reputation.js';
import TerminalUI from './TerminalUI.js';
import SummaryUI from './SummaryUI.js';
import PauseUI from './PauseUI.js';

const IDs = [
  'loading', 'hud', 'prompt', 'cashText', 'timeText', 'clockBox', 'carry', 'msg',
  'startOverlay', 'pauseOverlay', 'terminalOverlay', 'checkoutOverlay', 'summaryOverlay', 'confirmOverlay',
  'tabContent', 'sensVal', 'repText', 'repBox', 'goalList', 'termCash', 'checkoutBody', 'summaryBody', 'sumDay'
];

export default class UIManager {
  constructor(game) {
    this.game = game;
    this.el = {};
    for (const id of IDs) this.el[id] = document.getElementById(id);
    this.terminal = new TerminalUI(game, this);
    this.summary = new SummaryUI(game, this);
    this.pause = new PauseUI(game, this);
    this.bindStatic();
  }

  bindStatic() {
    const g = this.game, el = this.el;
    document.getElementById('startBtn').onclick = () => {
      g.audio.init();
      this.hideAll();
      g.mode = 'playing';
      this.updateHUD();
      g.input.requestLock();
    };
    document.getElementById('newGameBtn').onclick = () => {
      this.askConfirm(t('confirm.newGame'), () => g.newGame());
    };
    document.getElementById('resumeBtn').onclick = () => {
      this.hideAll(); g.mode = 'playing'; g.input.requestLock();
    };
    document.getElementById('saveBtn').onclick = () => g.save(true);
    document.getElementById('resetBtn').onclick = () => {
      this.askConfirm(t('confirm.reset'), () => g.newGame());
    };
    document.getElementById('closeBtn').onclick = () => { if (g.mode === 'playing') g.closeStore(); };
    document.getElementById('termClose').onclick = () => this.closeTerminal();
    document.getElementById('nextDayBtn').onclick = () => this.summary.nextDay();
    document.querySelectorAll('.tab').forEach(tab => {
      tab.onclick = () => { this.terminal.activeTab = tab.dataset.tab; this.terminal.render(); };
    });
    document.querySelectorAll('.langBtn').forEach(b => {
      b.onclick = () => g.setLanguage(getLang() === 'ar' ? 'en' : 'ar');
    });
    document.getElementById('langSelect').onchange = e => g.setLanguage(e.target.value);
    this.refreshTexts();
  }

  show(name) {
    const key = name + 'Overlay';
    if (this.el[key]) this.el[key].classList.add('show');
  }

  hide(name) {
    const key = name + 'Overlay';
    if (this.el[key]) this.el[key].classList.remove('show');
  }

  hideAll() {
    for (const key of ['start', 'pause', 'terminal', 'checkout', 'summary']) this.hide(key);
  }

  // In-page yes/no dialog: browser confirm() is blocked in embedded frames.
  // Focus moves to Cancel (the safe choice), Tab stays inside the dialog, Esc
  // cancels, and focus returns to the button that opened it.
  askConfirm(text, onYes) {
    const yes = document.getElementById('confirmYes');
    const no = document.getElementById('confirmNo');
    const opener = document.activeElement;
    const close = () => {
      this.hide('confirm');
      removeEventListener('keydown', onKey, true);
      if (opener && opener.focus) opener.focus();
    };
    const onKey = e => {
      // Capture listener on window runs before the game's own Escape handler; stop it there.
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); }
      else if (e.key === 'Tab') {
        e.preventDefault();
        (document.activeElement === yes ? no : yes).focus();
      }
    };
    document.getElementById('confirmText').textContent = text;
    yes.onclick = () => { close(); onYes(); };
    no.onclick = close;
    addEventListener('keydown', onKey, true);
    this.show('confirm');
    no.focus();
  }

  showPauseSettings() { this.show('pause'); this.pause.refresh(); }

  setPrompt(text) {
    const p = this.el.prompt;
    if (text === this._promptText) return;
    this._promptText = text;
    if (!text) { p.style.opacity = 0; return; }
    p.textContent = text;
    p.style.opacity = 1;
  }

  updateHUD() {
    const s = this.game.state;
    this.el.cashText.textContent = money(s.cash);
    const rep = Math.round(s.reputation);
    this.el.repText.textContent = rep;
    this.el.repText.style.color = rep >= 60 ? '#8ff0a4' : rep >= 35 ? '#ffd76b' : '#ff7b6b';
    this.el.repBox.title = t('hud.reputation', { label: t(reputationLabel(rep)) });
  }

  // Called every frame: only touch the DOM when the text actually changes.
  updateClock(text, day) {
    if (text === this._clockText && day === this._clockDay) return;
    this._clockText = text;
    this._clockDay = day;
    this.el.timeText.textContent = text;
    if (this.el.clockBox.firstChild) this.el.clockBox.firstChild.textContent = t('hud.day', { day }) + '  |  ';
  }

  // Re-render text that isn't tagged with data-i18n (after a language switch).
  refreshTexts() {
    this._clockText = this._clockDay = this._carryText = this._promptText = undefined;
    this.updateHUD();
    if (this.el.terminalOverlay.classList.contains('show')) this.terminal.render();
    document.title = t('app.title');
    document.querySelectorAll('.langBtn').forEach(b => { b.textContent = t('lang.switch'); });
    const sel = document.getElementById('langSelect');
    if (sel) sel.value = getLang();
  }

  updateGoals(html) {
    if (html === this._goalsHtml) return;
    this._goalsHtml = html;
    this.el.goalList.innerHTML = html;
  }

  updateCarry(text) {
    if (text === this._carryText) return;
    this._carryText = text;
    const c = this.el.carry;
    if (!text) { c.style.opacity = 0; return; }
    c.textContent = text;
    c.style.opacity = 1;
  }

  toast(msg, seconds = 2.4) {
    this.el.msg.textContent = msg;
    this.el.msg.style.opacity = 1;
    this.game.toastTimer = seconds;
  }

  openTerminal() {
    this.game.mode = 'modal';
    this.game.input.exitLock();
    this.terminal.activeTab = 'stock';
    this.show('terminal');
    this.terminal.render();
  }

  closeTerminal() {
    this.hide('terminal');
    this.game.mode = 'playing';
    this.game.input.requestLock();
  }

  showCheckout(html) {
    this.el.checkoutBody.innerHTML = html;
    this.show('checkout');
  }
}
