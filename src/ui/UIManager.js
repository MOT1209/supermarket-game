import { money } from '../utils/math.js';
import { t } from '../i18n/i18n.js';
import { reputationLabel } from '../systems/Reputation.js';
import TerminalUI from './TerminalUI.js';
import SummaryUI from './SummaryUI.js';
import PauseUI from './PauseUI.js';

const IDs = [
  'loading', 'hud', 'prompt', 'cashText', 'timeText', 'clockBox', 'carry', 'msg',
  'startOverlay', 'pauseOverlay', 'terminalOverlay', 'checkoutOverlay', 'summaryOverlay',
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
      if (confirm('Start a completely new game? Your current save will be erased.')) g.newGame();
    };
    document.getElementById('resumeBtn').onclick = () => {
      this.hideAll(); g.mode = 'playing'; g.input.requestLock();
    };
    document.getElementById('saveBtn').onclick = () => g.save(true);
    document.getElementById('resetBtn').onclick = () => {
      if (confirm('Reset all saved progress?')) g.newGame();
    };
    document.getElementById('closeBtn').onclick = () => { if (g.mode === 'playing') g.closeStore(); };
    document.getElementById('termClose').onclick = () => this.closeTerminal();
    document.getElementById('nextDayBtn').onclick = () => this.summary.nextDay();
    document.querySelectorAll('.tab').forEach(t => {
      t.onclick = () => { this.terminal.activeTab = t.dataset.tab; this.terminal.render(); };
    });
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
    if (this.el.clockBox.firstChild) this.el.clockBox.firstChild.textContent = `Day ${day}  |  `;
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

  toast(msg) {
    this.el.msg.textContent = msg;
    this.el.msg.style.opacity = 1;
    this.game.toastTimer = 2.4;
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
