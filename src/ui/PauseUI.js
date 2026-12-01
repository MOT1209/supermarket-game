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
    const vol = (id, key) => {
      const el = document.getElementById(id);
      el.oninput = () => {
        this.game.state[key] = parseInt(el.value, 10) / 100;
        this.game.audio.setVolumes(this.game.state.sfxVol, this.game.state.musicVol);
        this.showVolumes();
      };
      el.onchange = () => { this.game.save(); this.game.audio.play('coin'); };
    };
    vol('musicSlider', 'musicVol');
    vol('sfxSlider', 'sfxVol');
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
    document.getElementById('musicSlider').value = Math.round(this.game.state.musicVol * 100);
    document.getElementById('sfxSlider').value = Math.round(this.game.state.sfxVol * 100);
    this.showVolumes();
  }

  showVolumes() {
    document.getElementById('musicVal').textContent = Math.round(this.game.state.musicVol * 100) + '%';
    document.getElementById('sfxVal').textContent = Math.round(this.game.state.sfxVol * 100) + '%';
  }
}
