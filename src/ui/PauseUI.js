export default class PauseUI {
  constructor(game, ui) {
    this.game = game;
    this.ui = ui;
    const slider = document.getElementById('sensSlider');
    slider.oninput = e => {
      this.game.state.sensitivity = parseInt(e.target.value, 10) / 100000;
      this.ui.el.sensVal.textContent = this.game.state.sensitivity.toFixed(5);
      this.game.save();
    };
    document.getElementById('qualitySelect').onchange = e => {
      this.game.setQuality(e.target.value);
    };
    document.getElementById('mapToggle').onchange = e => {
      this.game.state.showMinimap = e.target.checked;
      this.game.minimap.setVisible(e.target.checked);
      this.game.save();
    };
    document.getElementById('fpsToggle').onchange = e => {
      this.game.state.showFps = e.target.checked;
      this.game.fps.setVisible(e.target.checked);
      this.game.save();
    };
  }

  refresh() {
    document.getElementById('sensSlider').value = Math.round(this.game.state.sensitivity * 100000);
    this.ui.el.sensVal.textContent = this.game.state.sensitivity.toFixed(5);
    document.getElementById('qualitySelect').value = this.game.state.quality;
    document.getElementById('fpsToggle').checked = !!this.game.state.showFps;
    document.getElementById('mapToggle').checked = this.game.state.showMinimap !== false;
  }
}
