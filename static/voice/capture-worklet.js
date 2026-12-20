// Nimmt das Mikrofon in Blöcken von ~85 ms ab und schickt sie an die Seite (FamHub-Sprachsteuerung).
class CaptureProcessor extends AudioWorkletProcessor {
	constructor() {
		super();
		this.size = Math.round(sampleRate * 0.085);
		this.buffer = new Float32Array(this.size);
		this.filled = 0;
	}

	process(inputs) {
		const channel = inputs[0] && inputs[0][0];
		if (!channel) return true;
		let offset = 0;
		while (offset < channel.length) {
			const n = Math.min(channel.length - offset, this.size - this.filled);
			this.buffer.set(channel.subarray(offset, offset + n), this.filled);
			this.filled += n;
			offset += n;
			if (this.filled === this.size) {
				this.port.postMessage(this.buffer);
				this.buffer = new Float32Array(this.size);
				this.filled = 0;
			}
		}
		return true;
	}
}

registerProcessor('famhub-capture', CaptureProcessor);
