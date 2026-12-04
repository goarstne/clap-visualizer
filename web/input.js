/**
 * Sound input in the browser for hosts without the plugin (tools/djay-bridge.js): ?input=1 takes the
 * default input, ?input=BlackHole the first input whose name contains that text. The analysis in
 * engine.js gets the same frames the plugin would send; the sound itself is not played back.
 */
(function (root) {
  'use strict';
  async function start(engine, name) {
    // Plain sound: echo cancelling, noise reduction and gain control would flatten the beat.
    const open = id => navigator.mediaDevices.getUserMedia({ audio: { ...(id ? { deviceId: { exact: id } } : {}), echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2 } });
    let stream = await open();
    if (name && name !== '1') {
      // Device names are only listed once the browser has given permission.
      const device = (await navigator.mediaDevices.enumerateDevices()).find(d => d.kind === 'audioinput' && d.label.toLowerCase().includes(name.toLowerCase()));
      if (!device) console.warn('input: no sound input named "' + name + '", using the default');
      else { stream.getTracks().forEach(track => track.stop()); stream = await open(device.deviceId); }
    }
    const context = new (root.AudioContext || root.webkitAudioContext)();
    engine.setTransport({ sampleRate: context.sampleRate });
    // shortcut: ScriptProcessor is deprecated but works everywhere; move to an AudioWorklet if it is removed.
    const node = context.createScriptProcessor(1024, 2, 2);
    node.onaudioprocess = event => {
      const buffer = event.inputBuffer, left = buffer.getChannelData(0);
      engine.audio({ left, right: buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left });
    };
    context.createMediaStreamSource(stream).connect(node); node.connect(context.destination);
    const resume = () => { if (context.state !== 'running') context.resume(); };
    root.addEventListener('pointerdown', resume); resume();
    return context;
  }
  root.VJInput = { start };
})(window);
