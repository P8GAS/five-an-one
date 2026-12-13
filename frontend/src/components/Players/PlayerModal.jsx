import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { get_team_logo } from "../../api/teams"
import PlayerStats from "./PlayerStats"
import s from "./PlayerModal.module.css"

function profileFacts(info) {
  if (!info) return []
  const birth = new Date(info.BIRTHDATE)
  const now = new Date()
  const age = now.getFullYear() - birth.getUTCFullYear()
    - Number(now.getMonth() * 100 + now.getDate() < birth.getUTCMonth() * 100 + birth.getUTCDate())
  const [feet, inches] = (info.HEIGHT || "").split("-").map(Number)
  const height = Math.round((feet * 12 + inches) * 2.54)
  const pick = Number(info.DRAFT_NUMBER)
  return [
    ["Âge", info.BIRTHDATE && age ? age + " ans" : "—"],
    ["Taille", height ? height + " cm" : "—"],
    ["Pays", info.COUNTRY || "—"],
    ["Draft", pick ? `${info.DRAFT_YEAR} · #${pick}` : info.DRAFT_NUMBER === "Undrafted" ? "Non drafté" : "—"],
  ]
}

function Profile({ player, data }) {
  const { profile, last, next } = data || {}
  return (
    <aside className={s.profile}>
      <div className={s.portrait}>
        <span aria-hidden="true">{player.NUM}</span>
        <img src={`https://cdn.nba.com/headshots/nba/latest/1040x760/${player.PLAYER_ID}.png`} alt="" />
      </div>
      <h2 id="player-title">{player.PLAYER_NAME}</h2>
      <div className={s.team}>
        <img width="34" height="34" src={get_team_logo(player.TEAM_ID)} alt="" />
        {player.TEAM_ABBREVIATION} · #{player.NUM ?? "—"} · {player.POSITION}
      </div>
      <dl>
        {profileFacts(profile).map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>
      {data && <div className={s.schedule}>
        <small>Dernier match · {player.TEAM_ABBREVIATION}</small>
        {last ? <b className={last.points > last.against ? s.green : s.red}>
          {last.points > last.against ? "Victoire" : "Défaite"} {last.points}–{last.against} · {last.opponent}
        </b> : "Indisponible"}
        <small>Prochain match</small>
        {next ? <><b>{player.TEAM_ABBREVIATION} vs {next.opponent}</b>
          <time dateTime={next.time}>{new Date(next.time).toLocaleString("fr-FR", {
            weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZoneName: "short",
          })}</time></> : "Non disponible"}
      </div>}
    </aside>
  )
}

// Rotate the original card to its edge before revealing the larger, blank reverse.
function flip(dialog, source) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return []
  const origin = source.getBoundingClientRect()
  const target = dialog.getBoundingClientRect()
  const dx = origin.left + origin.width / 2 - innerWidth / 2
  const dy = origin.top + origin.height / 2 - innerHeight / 2
  const front = source.cloneNode(true)
  front.removeAttribute("tabindex")
  front.setAttribute("aria-hidden", "true")
  Object.assign(front.style, {
    position: "absolute", left: "50%", top: "50%", width: source.offsetWidth + "px",
    marginLeft: -source.offsetWidth / 2 + "px", marginTop: -source.offsetHeight / 2 + "px",
    pointerEvents: "none", transition: "none",
  })
  dialog.append(front)
  const options = { duration: 620, fill: "both", easing: "cubic-bezier(.36,.1,.2,1)" }
  const scale = Math.min(1.5, target.width / source.offsetWidth)
  const face = front.animate([
    { transform: `translate(${dx}px,${dy}px) ${source.style.transform || "rotateY(0deg)"}` },
    { offset: .48, transform: `perspective(1500px) scale(${scale}) rotateY(90deg)`, opacity: 1 },
    { offset: .49, opacity: 0 }, { opacity: 0 },
  ], options)
  const back = dialog.firstElementChild.animate([
    { opacity: 0 }, { offset: .47, opacity: 0 },
    { offset: .48, opacity: 1, transform: "perspective(1500px) rotateY(-90deg) scale(.65)" },
    { opacity: 1, transform: "perspective(1500px) rotateY(0deg) scale(1)" },
  ], options)
  return [face, back]
}

export default function PlayerModal({ player, source, onClose }) {
  const ref = useRef(null)
  const animations = useRef([])
  const [closing, setClosing] = useState(false)
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useLayoutEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    animations.current = flip(dialog, source)
    const hidden = source.animate([{ opacity: 0 }, { opacity: 0 }], { fill: "both" })
    const overflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      for (const animation of animations.current) animation.cancel()
      dialog.querySelector("[aria-hidden='true'][role='button']")?.remove()
      hidden.cancel()
      document.body.style.overflow = overflow
      dialog.close()
      source.focus({ preventScroll: true })
    }
  }, [source])

  useEffect(() => {
    const controller = new AbortController()
    const base = import.meta.env.VITE_API_URL || "http://localhost:8000"
    fetch(`${base}/players/${player.PLAYER_ID}/details?team=${player.TEAM_ABBREVIATION}`, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error(response.statusText)
        return response.json()
      })
      .then(setData)
      .catch(() => { if (!controller.signal.aborted) setError(true) })
    return () => controller.abort()
  }, [player, attempt])

  function close() {
    if (closing) return
    setClosing(true)
    const active = animations.current
    active.forEach(animation => animation.reverse())
    Promise.allSettled(active.map(animation => animation.finished)).then(onClose)
  }

  return (
    <dialog ref={ref} className={s.modal} aria-labelledby="player-title"
      onCancel={e => { e.preventDefault(); close() }}
      onClick={e => { if (e.target === e.currentTarget) close() }}>
      <div className={s.back}>
        <div className={s.content} style={closing ? { visibility: "hidden" } : undefined}>
          <button className={s.close} aria-label="Fermer" onClick={close}>×</button>
          <Profile player={player} data={data} />
          <div className={s.panel}>
            {!data && !error && <p role="status">Chargement des statistiques…</p>}
            {(error || data?.missing.length > 0) && <p role="alert">
              Certaines données sont indisponibles. <button onClick={() => {
                setError(false)
                setAttempt(attempt + 1)
              }}>Réessayer</button>
            </p>}
            {data && <PlayerStats data={data} player={player} />}
          </div>
        </div>
      </div>
    </dialog>
  )
}
