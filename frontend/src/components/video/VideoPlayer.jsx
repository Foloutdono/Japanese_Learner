import { useEffect, useRef, forwardRef, useImperativeHandle } from 'react'
import { loadYouTubeIframeAPI } from '../../lib/youtubePlayer'

// Frame accuracy is not attempted -- 250ms is plenty to keep the
// subtitle overlay in sync with a human reading pace (see plan 019
// Step 5).
const POLL_MS = 250

// YouTube's states: playing, and buffering -- a stall to load more,
// which on a poor connection comes often. A stall is still the video
// playing as far as the learner is concerned (the bar offers Pause,
// and Pause pauses it), but its clock is not moving.
const PLAYING = 1
const BUFFERING = 3

// The IFrame API grows its methods on the player object when the frame
// is ready, not when `new YT.Player` returns -- so every call has to be
// guarded, and the sound is applied again from onReady.
function applySound(player, { volume, muted }) {
  if (!player || typeof player.setVolume !== 'function') return
  player.setVolume(volume)
  // setVolume does NOT lift a mute: a muted player moved to 80 is a
  // silent player that reads 80. Both halves, every time.
  if (muted) player.mute()
  else player.unMute()
}

// Thin wrapper around the official YouTube IFrame Player. Exposes
// seekTo/pause/play imperatively (AnalyzerScreen drives these -- e.g.
// pausing when the learner taps a word) and reports the current
// playback time upward via onTimeUpdate, polled rather than push-driven
// since the IFrame API has no time-update event of its own.
// `onPlayingChange(playing, moving)` (optional) reports whether the
// video is playing -- the IFrame's own truth, not a guess kept beside
// it, a stall to load more counted as playing -- and whether its clock
// is moving, which a stall's is not. The
// analyser's transport bar needs it: a play/pause control that tracks
// its own boolean drifts the moment the learner uses the iframe's
// native controls instead.
//
// `volume` (0-100) and `muted` are the same bargain for sound: they are
// applied to the player whenever they change, and `onVolumeChange`
// reports the iframe's own value back whenever the learner reaches
// past our bar for YouTube's own slider. Note that a phone browser (iOS
// especially) hands playback volume to the hardware buttons alone and
// ignores setVolume; mute still lands there, which is why the two are
// separate controls rather than one slider whose zero means silence.
//
// `onDurationChange` (optional) reports the video's length, in whole
// seconds, once the player knows it: the analyser's bar runs from 0 to
// it, so its clock reads the figures YouTube's own bar does.
export const VideoPlayer = forwardRef(function VideoPlayer({
  videoId,
  volume = 100,
  muted = false,
  // The playback speed (plan 134, the desk's 0.75x for a fast line).
  // Asked of the player on ready and on every change, like the sound.
  rate = 1,
  onTimeUpdate,
  onPlayingChange,
  onVolumeChange,
  onDurationChange,
}, ref) {
  const containerRef = useRef(null)
  const playerRef = useRef(null)
  const intervalRef = useRef(null)
  // What we last ASKED the player for, readable from the poll and from
  // onReady without re-running the effect that builds the iframe.
  const wantRef = useRef({ volume, muted })
  const rateRef = useRef(rate)
  // What the player last REPORTED. The pair is what makes the read-back
  // below race-free -- see readSound.
  const liveRef = useRef(null)

  // ── Why the callbacks live in a ref ──
  // The poll and the state listener are installed ONCE (the effect
  // below depends on videoId alone, or the player would be torn down
  // and rebuilt on every parent render), so they outlive the render
  // that installed them -- and a prop captured there is frozen for the
  // life of the player. onTimeUpdate is rebuilt whenever 追従 flips,
  // which means the toggle never reached the poll: the line went on
  // following the clock after the learner had taken the wheel. Read
  // through a ref refreshed every render, the poll always calls the
  // current one.
  const handlersRef = useRef({ onTimeUpdate, onPlayingChange, onVolumeChange, onDurationChange })
  // Refreshed in an effect rather than during render: a render React
  // throws away must not be able to leave its callbacks behind.
  useEffect(() => {
    handlersRef.current = { onTimeUpdate, onPlayingChange, onVolumeChange, onDurationChange }
  })

  useEffect(() => {
    let cancelled = false

    // The iframe's own volume slider is right there under the video, so
    // the bar reads the player rather than trusting its own state --
    // the same bargain onPlayingChange strikes for play/pause.
    //
    // Two conditions, and the pair is what keeps our own writes from
    // fighting the read-back. A poll can land in the gap between
    // setVolume() and YouTube applying it, and reporting THAT reading
    // upward would snap the dial back under the learner's finger. But
    // in that gap the player still reads its OLD value -- unchanged
    // since the previous poll -- so requiring the reading to have MOVED
    // since the last poll excludes it, and requiring it to disagree
    // with what we asked for excludes our own settled writes.
    function readSound(player) {
      const report = handlersRef.current.onVolumeChange
      if (!report || typeof player.getVolume !== 'function') return
      const live = { volume: Math.round(player.getVolume()), muted: player.isMuted() === true }
      const prev = liveRef.current
      liveRef.current = live
      if (!prev || (live.volume === prev.volume && live.muted === prev.muted)) return
      const want = wantRef.current
      if (live.volume === want.volume && live.muted === want.muted) return
      report(live)
    }

    // What the screen was last told; a fresh player is paused. Read on
    // every poll as well as on every event, so a change no event told of
    // (an iframe that reloaded itself, a message never delivered) is
    // caught within a poll, and one already told is not told twice.
    let told = { playing: false, moving: false }
    function tellState(state) {
      const playing = state === PLAYING || state === BUFFERING
      const moving = state === PLAYING
      if (playing === told.playing && moving === told.moving) return
      told = { playing, moving }
      handlersRef.current.onPlayingChange?.(playing, moving)
    }

    // The length is 0 until the player has the video's metadata, and a
    // live stream's grows: read on every poll, told when it changes.
    let length = 0
    function readDuration(player) {
      if (typeof player.getDuration !== 'function') return
      const seconds = Math.floor(player.getDuration() || 0)
      if (seconds <= 0 || seconds === length) return
      length = seconds
      handlersRef.current.onDurationChange?.(seconds)
    }

    loadYouTubeIframeAPI().then(YT => {
      if (cancelled || !containerRef.current) return
      playerRef.current = new YT.Player(containerRef.current, {
        videoId,
        playerVars: { rel: 0 },
        events: {
          onReady: () => {
            // The learner's saved sound, applied before the first frame
            // plays rather than a beat into it.
            applySound(playerRef.current, wantRef.current)
            playerRef.current?.setPlaybackRate?.(rateRef.current)
            intervalRef.current = setInterval(() => {
              const player = playerRef.current
              if (!player || typeof player.getCurrentTime !== 'function') return
              // The state before the clock: a stall read here stops the
              // clock before its reading is carried.
              if (typeof player.getPlayerState === 'function') tellState(player.getPlayerState())
              handlersRef.current.onTimeUpdate(player.getCurrentTime())
              readSound(player)
              readDuration(player)
            }, POLL_MS)
          },
          onStateChange: e => tellState(e.data),
        },
      })
    }).catch(() => {
      // The API never arrived (lib/youtubePlayer.js): the frame stays
      // empty, and the next mount of this video asks for it again.
    })
    return () => {
      cancelled = true
      if (intervalRef.current) clearInterval(intervalRef.current)
      if (playerRef.current?.destroy) playerRef.current.destroy()
      playerRef.current = null
    }
    // videoId only -- see the handlersRef note above for how the poll
    // reaches the current callbacks without rebuilding the player.
  }, [videoId])

  useEffect(() => {
    wantRef.current = { volume, muted }
    applySound(playerRef.current, wantRef.current)
  }, [volume, muted])

  useEffect(() => {
    rateRef.current = rate
    playerRef.current?.setPlaybackRate?.(rate)
  }, [rate])

  // A player not ready yet has none of its methods -- on a slow
  // connection the frame takes a while, and the learner presses on
  // meanwhile -- so nothing is asked of it, and a seek not sent says so.
  useImperativeHandle(ref, () => ({
    seekTo(seconds) {
      const player = playerRef.current
      if (typeof player?.seekTo !== 'function') return false
      player.seekTo(seconds, true)
      return true
    },
    pause() {
      const player = playerRef.current
      if (typeof player?.pauseVideo === 'function') player.pauseVideo()
    },
    play() {
      const player = playerRef.current
      if (typeof player?.playVideo === 'function') player.playVideo()
    },
    // The clock now, not at the last poll: the stop at a sentence's end
    // (AnalyzerScreen) reads it to land inside the sentence it stopped.
    currentTime() {
      const player = playerRef.current
      return typeof player?.getCurrentTime === 'function' ? player.getCurrentTime() : null
    },
    // The video's own title, once the player has its metadata: the name
    // the song sheet proposes for the song's decks (plan 215). Empty
    // until then, or where the player does not say.
    title() {
      const player = playerRef.current
      return typeof player?.getVideoData === 'function' ? (player.getVideoData()?.title ?? '') : ''
    },
    // ...and its channel, the same way: with the title, what a line's
    // translation and its explanation are told the video is (plan 235).
    channel() {
      const player = playerRef.current
      return typeof player?.getVideoData === 'function' ? (player.getVideoData()?.author ?? '') : ''
    },
  }), [])

  return <div className="video-player__frame"><div ref={containerRef} /></div>
})
