/*
 * Small dependency-free WebRTC client for a study pod.
 *
 * The server is a short-polling signalling relay. This class owns only
 * ephemeral peer connections and local/remote MediaStreams: it never records
 * media and never asks for a device until enable/toggleCamera or
 * enable/toggleMicrophone is called explicitly.
 */

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function randomId(prefix = 'rtc') {
  if (globalThis.crypto?.randomUUID) return `${prefix}_${globalThis.crypto.randomUUID()}`;
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

function asError(value, fallback = 'RTC request failed') {
  if (value instanceof Error) return value;
  const error = new Error(typeof value === 'string' ? value : fallback);
  if (value && typeof value === 'object' && 'status' in value) error.status = value.status;
  return error;
}

export class StudyMedia {
  constructor(options = {}) {
    if (!options || typeof options !== 'object') throw new TypeError('StudyMedia options are required');
    if (!options.podId) throw new TypeError('StudyMedia requires podId');
    this.api = options.api;
    this.podId = String(options.podId);
    this.onStatus = typeof options.onStatus === 'function' ? options.onStatus : () => {};
    this.onParticipants = typeof options.onParticipants === 'function' ? options.onParticipants : () => {};
    this.onStream = typeof options.onStream === 'function' ? options.onStream : () => {};
    this.onError = typeof options.onError === 'function' ? options.onError : () => {};
    this.onSignal = typeof options.onSignal === 'function' ? options.onSignal : null;
    this.iceServers = Array.isArray(options.iceServers) ? options.iceServers : [];
    this.connectionId = options.connectionId || randomId('connection');
    this.localUserId = '';
    this.sessionId = '';
    this.token = '';
    this.cursor = 0;
    this.joined = false;
    this.joining = false;
    this.rejoining = false;
    this.destroyed = false;
    this.cameraEnabled = false;
    this.microphoneEnabled = false;
    this.localStream = null;
    this.peers = new Map();
    this.participantMap = new Map();
    this.remoteStreams = new Map();
    this.heartbeatTimer = null;
    this.polling = false;
    this.reconnectTimer = null;
    this.presenceStatus = 'offline';
    this.mediaStatus = 'offline';
    this.lastStatus = null;
  }

  _status(extra = {}) {
    const status = {
      presence: this.presenceStatus,
      presenceStatus: this.presenceStatus,
      media: this.mediaStatus,
      mediaStatus: this.mediaStatus,
      sessionId: this.sessionId || null,
      podId: this.podId,
      ...extra
    };
    this.lastStatus = status;
    try {
      this.onStatus(status);
    } catch (error) {
      this.onError(asError(error));
    }
    return status;
  }

  _error(error, context) {
    const failure = asError(error);
    if (context) failure.context = context;
    try {
      this.onError(failure);
    } catch {
      // Consumer callbacks must never stop signalling cleanup.
    }
    return failure;
  }

  async _request(path, options = {}) {
    const requestOptions = { ...options };
    requestOptions.headers = { 'content-type': 'application/json', ...(options.headers || {}) };
    let result;
    try {
      if (typeof this.api === 'function') {
        result = await this.api(path, requestOptions);
      } else if (this.api && typeof this.api.request === 'function') {
        result = await this.api.request(path, requestOptions);
      } else if (this.api && typeof this.api.fetch === 'function') {
        result = await this.api.fetch(path, requestOptions);
      } else if (this.api && requestOptions.method?.toUpperCase() === 'GET' && typeof this.api.get === 'function') {
        result = await this.api.get(path, requestOptions);
      } else if (this.api && requestOptions.method?.toUpperCase() === 'POST' && typeof this.api.post === 'function') {
        result = await this.api.post(path, requestOptions.body, requestOptions);
      } else {
        const base = typeof this.api === 'string' ? this.api : this.api?.baseUrl || '';
        result = await fetch(`${base}${path}`, { credentials: 'include', ...requestOptions });
      }
    } catch (error) {
      throw this._error(error, path);
    }
    if (result && typeof result.json === 'function') {
      if (result.ok === false) {
        const error = new Error(`RTC request failed (${result.status})`);
        error.status = result.status;
        throw error;
      }
      try {
        const value = await result.json();
        if (result.status >= 400) {
          const error = new Error(value?.error || `RTC request failed (${result.status})`);
          error.status = result.status;
          throw error;
        }
        return value;
      } catch (error) {
        if (error?.status) throw error;
        throw asError(error, 'Invalid RTC response');
      }
    }
    if (result && typeof result === 'object' && result.error && result.status >= 400) {
      const error = new Error(result.error);
      error.status = result.status;
      throw error;
    }
    return result || {};
  }

  _credentials() {
    return { sessionId: this.sessionId, token: this.token };
  }

  async join() {
    if (this.destroyed) throw new Error('StudyMedia has been destroyed');
    if (this.joined) return { sessionId: this.sessionId, token: this.token, participants: [...this.participantMap.values()] };
    if (this.joining) return this.joining;
    this.joining = this._join();
    try {
      return await this.joining;
    } finally {
      this.joining = false;
    }
  }

  start() {
    return this.join();
  }

  async _join() {
    this.presenceStatus = 'joining';
    this._status({ reason: 'join' });
    let config;
    try {
      config = await this._request('/rtc/config', { method: 'GET' });
      if (Array.isArray(config?.iceServers)) this.iceServers = config.iceServers;
    } catch (error) {
      // ICE configuration is optional. A direct host connection can still be
      // attempted, and a failed config request must not request a camera.
      this._error(error, 'rtc-config');
    }
    const joined = await this._request(`/pods/${encodeURIComponent(this.podId)}/rtc/join`, {
      method: 'POST',
      body: JSON.stringify({ connectionId: this.connectionId })
    });
    this.localUserId = String(joined?.userId || joined?.participant?.userId || '');
    this.sessionId = String(joined?.sessionId || '');
    this.token = String(joined?.token || '');
    if (!this.sessionId || !this.token) throw new Error('RTC join did not return a session token');
    this.joined = true;
    this.presenceStatus = 'online';
    this.mediaStatus = 'offline';
    this.cursor = Number(joined?.cursor || 0) || 0;
    this._setParticipants(joined?.participants || []);
    this._status({ reason: 'joined' });
    this._startHeartbeat(joined?.heartbeatIntervalMs);
    this._pollEvents();
    return joined;
  }

  _startHeartbeat(interval) {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    const milliseconds = Math.max(1000, Math.min(20_000, Number(interval) || 12_000));
    this.heartbeatTimer = setInterval(() => {
      this._heartbeat().catch((error) => this._error(error, 'heartbeat'));
    }, milliseconds);
  }

  async _heartbeat() {
    if (!this.joined) return;
    try {
      const result = await this._request(`/pods/${encodeURIComponent(this.podId)}/rtc/heartbeat`, {
        method: 'POST',
        body: JSON.stringify({ ...this._credentials(), mediaStatus: this._serverMediaStatus() })
      });
      this._setParticipants(result?.participants || []);
      this.presenceStatus = 'online';
      this._status({ reason: 'heartbeat' });
    } catch (error) {
      if (error?.status === 401 || error?.status === 403) {
        await this._rejoin('heartbeat-expired');
        return;
      }
      this.presenceStatus = 'degraded';
      this._status({ reason: 'heartbeat-failed' });
      throw error;
    }
  }

  _serverMediaStatus() {
    if (this.mediaStatus === 'connected') return 'connected';
    if (this.cameraEnabled || this.microphoneEnabled) return 'connecting';
    return 'offline';
  }

  async _pollEvents() {
    if (this.polling) return;
    this.polling = true;
    while (this.joined && !this.destroyed) {
      try {
        const result = await this._request(`/pods/${encodeURIComponent(this.podId)}/rtc/events?sessionId=${encodeURIComponent(this.sessionId)}&token=${encodeURIComponent(this.token)}&after=${this.cursor}&waitMs=10000`, { method: 'GET' });
        if (Array.isArray(result?.events)) {
          for (const event of result.events) {
            if (Number(event?.id) > this.cursor) this.cursor = Number(event.id);
            await this._handleEvent(event);
          }
        }
        if (Number(result?.nextCursor) > this.cursor) this.cursor = Number(result.nextCursor);
        this._setParticipants(result?.participants || [...this.participantMap.values()]);
      } catch (error) {
        if (!this.joined || this.destroyed) break;
        if (error?.status === 401 || error?.status === 403) {
          await this._rejoin('events-expired');
          // _rejoin rotates the session while this polling loop is still the
          // owner of the loop; continue with the fresh credentials rather
          // than starting a competing long poll.
          continue;
        }
        this.presenceStatus = 'degraded';
        this._status({ reason: 'events-failed' });
        await sleep(1000);
      }
    }
    this.polling = false;
  }

  _setParticipants(participants) {
    if (!Array.isArray(participants)) return;
    const incoming = new Map();
    for (const participant of participants) {
      if (!participant?.sessionId || participant.sessionId === this.sessionId) continue;
      incoming.set(String(participant.sessionId), { ...participant });
    }
    for (const [sessionId, participant] of this.participantMap) {
      if (!incoming.has(sessionId)) this._removePeer(sessionId, participant);
    }
    this.participantMap = incoming;
    try {
      this.onParticipants([...incoming.values()]);
    } catch (error) {
      this._error(error, 'participants-callback');
    }
    for (const participant of incoming.values()) this._ensurePeer(participant);
  }

  async _handleEvent(event) {
    if (!event || typeof event !== 'object') return;
    if (event.type === 'participant.joined' || event.type === 'participant.updated') {
      if (event.sessionId && event.sessionId !== this.sessionId) {
        this.participantMap.set(String(event.sessionId), { ...event });
        this._notifyParticipants();
        this._ensurePeer(event);
      }
      return;
    }
    if (event.type === 'participant.left') {
      const participant = this.participantMap.get(String(event.sessionId));
      this.participantMap.delete(String(event.sessionId));
      this._removePeer(String(event.sessionId), participant || event);
      this._notifyParticipants();
      return;
    }
    if (event.type === 'signal') {
      if (event.toSessionId && event.toSessionId !== this.sessionId) return;
      if (this.onSignal) {
        try {
          this.onSignal(event);
        } catch (error) {
          this._error(error, 'signal-callback');
        }
      }
      const participant = this.participantMap.get(String(event.fromSessionId)) || {
        sessionId: event.fromSessionId,
        userId: event.fromUserId,
        presenceStatus: 'online'
      };
      const peer = this._ensurePeer(participant);
      if (peer) await this._handleSignal(peer, event.signalType || event.type, event.payload || event.signal);
    }
  }

  _notifyParticipants() {
    try {
      this.onParticipants([...this.participantMap.values()]);
    } catch (error) {
      this._error(error, 'participants-callback');
    }
  }

  _isOfferOwner(participant) {
    // Compare stable code-point keys, not localeCompare: two browsers with
    // different locales must make the same deterministic offer choice.
    const local = `${String(this.localUserId || '')}\u0000${String(this.sessionId || '')}`;
    const remote = `${String(participant?.userId || '')}\u0000${String(participant?.sessionId || '')}`;
    return local < remote;
  }

  _ensurePeer(participant) {
    const sessionId = String(participant?.sessionId || '');
    if (!sessionId || sessionId === this.sessionId) return null;
    if (this.peers.has(sessionId)) {
      const entry = this.peers.get(sessionId);
      entry.participant = { ...entry.participant, ...participant };
      return entry;
    }
    if (typeof globalThis.RTCPeerConnection !== 'function') {
      this.mediaStatus = 'unavailable';
      this._status({ reason: 'webrtc-unavailable', peerSessionId: sessionId });
      return null;
    }
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    const entry = {
      sessionId,
      participant: { ...participant },
      pc,
      polite: !this._isOfferOwner(participant),
      makingOffer: false,
      ignoreOffer: false,
      remoteDescriptionSet: false,
      pendingCandidates: [],
      connected: false,
      retryTimer: null,
      closed: false
    };
    this.peers.set(sessionId, entry);
    pc.onicecandidate = ({ candidate }) => {
      this._sendSignal(entry, 'ice-candidate', candidate ? {
        candidate: candidate.candidate,
        sdpMid: candidate.sdpMid,
        sdpMLineIndex: candidate.sdpMLineIndex,
        usernameFragment: candidate.usernameFragment
      } : null);
    };
    pc.ontrack = (event) => {
      const stream = event.streams?.[0] || this._streamForRemote(entry, event.track);
      this.remoteStreams.set(sessionId, stream);
      try {
        this.onStream(stream, entry.participant);
      } catch (error) {
        this._error(error, 'stream-callback');
      }
    };
    pc.onnegotiationneeded = () => {
      this._negotiate(entry).catch((error) => this._error(error, 'negotiation'));
    };
    pc.onconnectionstatechange = () => this._connectionState(entry);
    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'failed') this._recoverPeer(entry);
      if (pc.iceConnectionState === 'disconnected') this._scheduleRecovery(entry);
    };
    try {
      // Receive-only transceivers do not request a microphone or camera. They
      // allow a real SDP/ICE connection while both local devices are off.
      pc.addTransceiver('audio', { direction: 'recvonly' });
      pc.addTransceiver('video', { direction: 'recvonly' });
      this._applyLocalTracks(entry);
    } catch (error) {
      this._error(error, 'transceiver-setup');
    }
    if (this._isOfferOwner(participant)) queueMicrotask(() => this._negotiate(entry).catch((error) => this._error(error, 'initial-offer')));
    return entry;
  }

  _streamForRemote(entry, track) {
    let stream = this.remoteStreams.get(entry.sessionId);
    if (!stream && typeof globalThis.MediaStream === 'function') stream = new MediaStream();
    if (stream && !stream.getTracks().includes(track)) stream.addTrack(track);
    return stream;
  }

  _applyLocalTracks(entry) {
    if (!this.localStream || !entry?.pc) return;
    for (const kind of ['audio', 'video']) {
      const track = this.localStream.getTracks().find((item) => item.kind === kind && item.enabled !== false);
      const transceiver = entry.pc.getTransceivers().find((item) => item.receiver?.track?.kind === kind);
      if (transceiver) {
        transceiver.sender.replaceTrack(track || null).catch((error) => this._error(error, 'replace-track'));
        transceiver.direction = track ? 'sendrecv' : 'recvonly';
      } else if (track) {
        entry.pc.addTrack(track, this.localStream);
      }
    }
  }

  async _negotiate(entry, force = false, iceRestart = false) {
    if (!this.joined || !entry || entry.closed || entry.pc.signalingState === 'closed') return;
    if (!force && !this._isOfferOwner(entry.participant)) return;
    if (entry.makingOffer || entry.pc.signalingState !== 'stable') return;
    entry.makingOffer = true;
    try {
      const offer = await entry.pc.createOffer(iceRestart ? { iceRestart: true } : undefined);
      await entry.pc.setLocalDescription(offer);
      await this._sendSignal(entry, 'offer', { type: offer.type, sdp: offer.sdp });
    } catch (error) {
      this._error(error, 'create-offer');
    } finally {
      entry.makingOffer = false;
    }
  }

  async _sendSignal(entry, type, payload) {
    if (!this.joined || !entry || entry.closed) return;
    try {
      await this._request(`/pods/${encodeURIComponent(this.podId)}/rtc/signal`, {
        method: 'POST',
        body: JSON.stringify({ ...this._credentials(), toSessionId: entry.sessionId, type, payload })
      });
    } catch (error) {
      if (error?.status === 401 || error?.status === 403) await this._rejoin('signal-expired');
      else this._error(error, 'signal');
    }
  }

  async _handleSignal(entry, type, payload) {
    if (!entry || entry.closed || !entry.pc) return;
    const pc = entry.pc;
    if (type === 'ice-candidate' || type === 'candidate') {
      if (!payload || payload.candidate === null || payload.candidate) {
        if (entry.remoteDescriptionSet) {
          try {
            await pc.addIceCandidate(payload);
          } catch (error) {
            if (!entry.ignoreOffer) this._error(error, 'add-ice-candidate');
          }
        } else {
          entry.pendingCandidates.push(payload);
          if (entry.pendingCandidates.length > 64) entry.pendingCandidates.shift();
        }
      }
      return;
    }
    if (type !== 'offer' && type !== 'answer') return;
    const description = payload && typeof payload === 'object' ? payload : null;
    if (!description?.sdp) return;
    const offerCollision = type === 'offer' && (entry.makingOffer || pc.signalingState !== 'stable');
    entry.ignoreOffer = !entry.polite && offerCollision;
    if (entry.ignoreOffer) return;
    try {
      if (offerCollision && entry.polite && pc.signalingState === 'have-local-offer') await pc.setLocalDescription({ type: 'rollback' });
      await pc.setRemoteDescription(description);
      entry.remoteDescriptionSet = true;
      for (const candidate of entry.pendingCandidates.splice(0)) {
        try {
          await pc.addIceCandidate(candidate);
        } catch (error) {
          if (!entry.ignoreOffer) this._error(error, 'buffered-ice-candidate');
        }
      }
      if (type === 'offer') {
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await this._sendSignal(entry, 'answer', { type: answer.type, sdp: answer.sdp });
      }
    } catch (error) {
      this._error(error, 'remote-description');
    }
  }

  _connectionState(entry) {
    if (entry.closed) return;
    const state = entry.pc.connectionState;
    if (state === 'connected') {
      entry.connected = true;
      this.mediaStatus = 'connected';
      this._status({ reason: 'peer-connected', peerSessionId: entry.sessionId, peerMediaStatus: 'connected' });
      return;
    }
    if (state === 'connecting' || state === 'new') {
      if (this.mediaStatus !== 'connected') this.mediaStatus = this.cameraEnabled || this.microphoneEnabled ? 'connecting' : 'connecting';
      this._status({ reason: 'peer-connecting', peerSessionId: entry.sessionId, peerMediaStatus: 'connecting' });
      return;
    }
    if (state === 'disconnected' || state === 'failed') {
      entry.connected = false;
      this.mediaStatus = this.peers.size && [...this.peers.values()].some((peer) => peer.connected) ? 'connected' : 'disconnected';
      this._status({ reason: 'peer-disconnected', peerSessionId: entry.sessionId, peerMediaStatus: 'disconnected' });
      this._scheduleRecovery(entry);
      return;
    }
    if (state === 'closed') this._removePeer(entry.sessionId, entry.participant);
  }

  _scheduleRecovery(entry) {
    if (entry.retryTimer || !this.joined) return;
    entry.retryTimer = setTimeout(() => {
      entry.retryTimer = null;
      this._recoverPeer(entry).catch((error) => this._error(error, 'peer-recovery'));
    }, 1000);
  }

  async _recoverPeer(entry) {
    if (!this.joined || entry.closed) return;
    if (entry.pc.restartIce && this._isOfferOwner(entry.participant)) {
      entry.pc.restartIce();
      await this._negotiate(entry, true, true);
    } else {
      await this._rejoin('peer-failed');
    }
  }

  _removePeer(sessionId, participant) {
    const entry = this.peers.get(sessionId);
    if (entry) {
      entry.closed = true;
      if (entry.retryTimer) clearTimeout(entry.retryTimer);
      try {
        entry.pc.close();
      } catch {
        // A browser can throw when a connection was already closed.
      }
      this.peers.delete(sessionId);
    }
    const stream = this.remoteStreams.get(sessionId);
    this.remoteStreams.delete(sessionId);
    if (stream) {
      for (const track of stream.getTracks?.() || []) track.stop();
      try {
        this.onStream(null, participant || { sessionId });
      } catch (error) {
        this._error(error, 'stream-ended-callback');
      }
    }
    if (!this.peers.size && this.mediaStatus === 'connected') this.mediaStatus = this.cameraEnabled || this.microphoneEnabled ? 'enabled' : 'offline';
  }

  async _rejoin(reason) {
    if (this.rejoining || this.destroyed) return;
    this.rejoining = true;
    const hadPresence = this.joined;
    this.joined = false;
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    for (const entry of this.peers.values()) this._removePeer(entry.sessionId, entry.participant);
    this.peers.clear();
    if (hadPresence && this.sessionId && this.token) {
      try {
        await this._request(`/pods/${encodeURIComponent(this.podId)}/rtc/leave`, { method: 'POST', body: JSON.stringify(this._credentials()) });
      } catch {
        // The session may already have expired; joining with a fresh token is safe.
      }
    }
    this.sessionId = '';
    this.token = '';
    this.cursor = 0;
    this.presenceStatus = 'reconnecting';
    this._status({ reason });
    try {
      await this.join();
    } catch (error) {
      this.presenceStatus = 'degraded';
      this._status({ reason: 'rejoin-failed' });
      this._error(error, 'rejoin');
    } finally {
      this.rejoining = false;
    }
  }

  async _setDevice(kind, enabled) {
    const isVideo = kind === 'video';
    if (enabled && !this.localStream) {
      if (!globalThis.navigator?.mediaDevices?.getUserMedia) {
        this.mediaStatus = 'unavailable';
        this._status({ reason: 'media-device-unavailable' });
        throw new Error('getUserMedia is unavailable in this browser');
      }
      this.mediaStatus = 'requesting';
      this._status({ reason: `request-${kind}` });
      try {
        this.localStream = await navigator.mediaDevices.getUserMedia({ video: isVideo, audio: !isVideo });
      } catch (error) {
        this.mediaStatus = 'error';
        this._status({ reason: `request-${kind}-denied` });
        throw this._error(error, `getUserMedia-${kind}`);
      }
    } else if (enabled && this.localStream && !this.localStream.getTracks().some((track) => track.kind === kind && track.readyState !== 'ended')) {
      if (!globalThis.navigator?.mediaDevices?.getUserMedia) throw new Error('getUserMedia is unavailable in this browser');
      try {
        const added = await navigator.mediaDevices.getUserMedia({ video: isVideo, audio: !isVideo });
        for (const track of added.getTracks()) this.localStream.addTrack(track);
      } catch (error) {
        this.mediaStatus = 'error';
        this._status({ reason: `request-${kind}-denied` });
        throw this._error(error, `getUserMedia-${kind}`);
      }
    }
    const track = this.localStream?.getTracks().find((item) => item.kind === kind && item.readyState !== 'ended');
    if (enabled) {
      if (!track) throw new Error(`No ${kind} track was returned by the browser`);
      track.enabled = true;
      if (isVideo) this.cameraEnabled = true;
      else this.microphoneEnabled = true;
      for (const entry of this.peers.values()) this._applyLocalTracks(entry);
      for (const entry of this.peers.values()) this._negotiate(entry, true).catch((error) => this._error(error, 'media-negotiation'));
    } else {
      if (track) {
        track.enabled = false;
        track.stop();
        for (const entry of this.peers.values()) {
          const sender = entry.pc.getSenders().find((item) => item.track === track);
          if (sender) sender.replaceTrack(null).catch((error) => this._error(error, 'remove-track'));
          const transceiver = entry.pc.getTransceivers().find((item) => item.receiver?.track?.kind === kind);
          if (transceiver) transceiver.direction = 'recvonly';
        }
      }
      if (isVideo) this.cameraEnabled = false;
      else this.microphoneEnabled = false;
      for (const entry of this.peers.values()) this._negotiate(entry, true).catch((error) => this._error(error, 'media-negotiation'));
      if (!this.cameraEnabled && !this.microphoneEnabled) {
        for (const localTrack of this.localStream?.getTracks() || []) localTrack.stop();
        this.localStream = null;
      }
    }
    if (this.mediaStatus !== 'connected') this.mediaStatus = this.cameraEnabled || this.microphoneEnabled ? 'enabled' : 'offline';
    this._status({ reason: `${kind}-${enabled ? 'enabled' : 'disabled'}` });
    return this.localStream;
  }

  toggleCamera(enabled = !this.cameraEnabled) {
    return this._setDevice('video', Boolean(enabled));
  }

  enableCamera(enabled = true) {
    return this.toggleCamera(enabled);
  }

  setCamera(enabled) {
    return this.toggleCamera(enabled);
  }

  toggleMicrophone(enabled = !this.microphoneEnabled) {
    return this._setDevice('audio', Boolean(enabled));
  }

  enableMicrophone(enabled = true) {
    return this.toggleMicrophone(enabled);
  }

  setMicrophone(enabled) {
    return this.toggleMicrophone(enabled);
  }

  setMic(enabled) {
    return this.toggleMicrophone(enabled);
  }

  setCameraEnabled(enabled) {
    return this.toggleCamera(enabled);
  }

  setMicrophoneEnabled(enabled) {
    return this.toggleMicrophone(enabled);
  }

  async leave() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = null;
    const wasJoined = this.joined;
    this.joined = false;
    if (wasJoined && this.sessionId && this.token) {
      try {
        await this._request(`/pods/${encodeURIComponent(this.podId)}/rtc/leave`, { method: 'POST', body: JSON.stringify(this._credentials()) });
      } catch (error) {
        this._error(error, 'leave');
      }
    }
    for (const entry of [...this.peers.values()]) this._removePeer(entry.sessionId, entry.participant);
    this.peers.clear();
    for (const track of this.localStream?.getTracks() || []) track.stop();
    this.localStream = null;
    this.participantMap.clear();
    this.sessionId = '';
    this.token = '';
    this.cursor = 0;
    this.presenceStatus = 'offline';
    this.mediaStatus = 'offline';
    this._status({ reason: 'leave' });
    this._notifyParticipants();
    return { left: true };
  }

  destroy() {
    this.destroyed = true;
    return this.leave();
  }

  getParticipants() {
    return [...this.participantMap.values()];
  }

  getLocalStream() {
    return this.localStream;
  }
}

export default StudyMedia;
