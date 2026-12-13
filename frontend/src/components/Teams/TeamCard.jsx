import { useRef } from "react"
import { get_team_logo } from "../../api/teams"
import { get_headshots } from "../../api/players"
import styles from "./TeamCard.module.css"

export default function TeamCard({ team, lineup, loading, rank, coach, favorite, onPin }) {
  const won = lineup?.outcome === "W"
  const result = lineup?.result
  const cardRef = useRef(null)
  const handle_mouse_move = (e) => {
    const card = cardRef.current
    if (!card) return
    const rect = card.getBoundingClientRect()
    const x = (e.clientX - rect.left) / rect.width   // 0 à 1
    const y = (e.clientY - rect.top) / rect.height   // 0 à 1
    const tiltX = (y - 0.5) * -12  // axe X inversé
    const tiltY = (x - 0.5) * 12   // axe Y inversé
    card.style.transform = `perspective(800px) rotateX(${tiltX}deg) rotateY(${tiltY}deg)`
  }

  const handle_mouse_leave = () => {
    const card = cardRef.current
    if (!card) return
    card.style.transform = `perspective(800px) rotateX(0deg) rotateY(0deg)`
  }

  return (
    <div
      className={styles.card}
      ref={cardRef}
      onMouseMove={handle_mouse_move}
      onMouseLeave={handle_mouse_leave}
    >
      <div className={styles.left}>
        <div className={styles.top}>
          <img src={get_team_logo(team.id)} alt={team.full_name} className={styles.logo} />
          <div className={styles.identity}>
            <span className={styles.city}>{team.city}</span>
            <h2 className={styles.name}>{team.nickname}</h2>
            <span className={styles.abbr}>{rank && `#${rank} · `}{team.abbreviation}</span>
          </div>
        </div>
        <button className={styles.pin} aria-pressed={favorite} onClick={onPin}
          aria-label={`Favori · ${team.full_name}`}>
          {favorite ? "★" : "☆"}
        </button>
        <div className={styles.infoRow}>
          <span className={styles.label}>Coach</span>
          <span className={styles.value}>{coach}</span>
        </div>
        <div className={styles.infoRow}>
          <span className={styles.label}>Cinq majeur</span>
          {lineup && <time className={styles.value} dateTime={lineup.date}>
            {lineup.date.slice(0, 10).split("-").reverse().join("/")}
          </time>}
        </div>
      </div>

      <div className={styles.divider} />

      <div className={styles.record}>
        {team.stats && <>
          <div className={styles.recordNumbers}>
            <span className={styles.wins}>{team.stats.wins}<em>W</em></span>
            <span className={styles.dash}>—</span>
            <span className={styles.losses}>{team.stats.losses}<em>L</em></span>
          </div>
          <div className={styles.recordBar}>
            <div
              className={styles.recordBarFill}
              style={{ width: `${(team.stats.wins / Math.max(1, team.stats.wins + team.stats.losses)) * 100}%` }}
            />
          </div>
        </>}
        {lineup && <div className={won ? styles.win : styles.loss}>
          {lineup.streak} {won ? "victoire" : "défaite"}{lineup.streak > 1 && "s"} de suite
        </div>}
        {result && <div className={styles.result}>
          <strong className={won ? styles.win : styles.loss}>
            {won ? "Victoire" : "Défaite"} {result.points}–{result.against}
          </strong>
          <span>contre {result.opponent}</span>
        </div>}
      </div>

      <div className={styles.divider} />

      {!loading && !lineup?.starters.length && <p className={styles.loading}>Cinq indisponible</p>}
      {loading && <p className={styles.loading}>Chargement…</p>}

      {lineup?.starters.length > 0 && (
        <div className={styles.starters}>
          {lineup.starters.map(player => (
            <div key={player.id} className={styles.starterWrapper}>
              <span className={styles.starterName}>
                {player.name}
              </span>
              <img
                loading="lazy"
                src={get_headshots(player.id)}
                alt={player.name}
                className={styles.starter}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
