import { useState } from "react"
import s from "./PlayerModal.module.css"

const primary = ["PTS", "REB", "AST", "STL", "BLK", "MIN"]
const extra = ["TOV", "PF", "OREB", "DREB", "PLUS_MINUS"]
const percent = n => n == null ? "—" : (100 * n).toFixed(1) + "%"
const date = g => g.date.split("-").reverse().join("/")

function Comparison({ fields, last, season }) {
  return (
    <div className={s.tableWrap}>
      <table>
        <thead><tr><th>Par match</th>{fields.map(k => <th key={k}>{k === "PLUS_MINUS" ? "+/−" : k}</th>)}</tr></thead>
        <tbody>
          <tr className={s.green}><th>Dernier</th>{fields.map(k => <td key={k}>{last?.[k] ?? "—"}</td>)}</tr>
          <tr><th>Saison</th>{fields.map(k => <td key={k}>{season?.[k] ?? "—"}</td>)}</tr>
        </tbody>
      </table>
    </div>
  )
}

const areas = [
  ["Restricted Area", 150, 47, "Cercle"],
  ["In The Paint (Non-RA)", 150, 90, "Raquette"],
  ["Mid-Range", 150, 148, "Mi-distance"],
  ["Left Corner 3", 23, 59, "Coin gauche"],
  ["Right Corner 3", 277, 59, "Coin droit"],
  ["Above the Break 3", 150, 204, "3 pts hors coins"],
]

function Court({ zones }) {
  if (!zones || !Object.keys(zones).length) return <p>Aucun tir disponible.</p>
  return (
    <div className={s.zones}>
      <svg viewBox="0 0 300 225" role="img" aria-label="Adresse par zone de tir">
        <g fill="none" stroke="#52647f">
          <rect x="1" y="1" width="298" height="223" rx="8" />
          <path d="M37 1 V81 A124 124 0 0 0 263 81 V1 M102 1 V112 H198 V1" />
          <path d="M102 112 A48 48 0 0 0 198 112 M125 32 A25 25 0 0 0 175 32 M130 20 H170" />
          <circle cx="150" cy="27" r="6" stroke="var(--accent)" />
        </g>
        {areas.map(([name, x, y]) => {
          const [made, attempts] = zones[name] || [0, 0]
          return <g key={name}>
            <title>{name} · {made}/{attempts}</title>
            <rect x={x-21} y={y-10} width="42" height="20" rx="6"
              fill={attempts ? `rgba(0,229,160,${.17 + .53 * made / attempts})` : "#172337"} />
            <text x={x} y={y+4} fontSize="11" fill="white" textAnchor="middle">
              {attempts ? Math.round(100 * made / attempts) + "%" : "—"}
            </text>
          </g>
        })}
      </svg>
      <dl>
        {[...areas, ["Backcourt", 0, 0, "Zone arrière"]].map(([key,,, label]) =>
          zones[key] && <div key={key}><dt>{label}</dt><dd>{zones[key].join(" / ")}</dd></div>)}
      </dl>
    </div>
  )
}

function Overview({ data, player }) {
  const { games, career, advanced, zones } = data
  const last = games[0]
  const season = { ...player, ...career?.find(row => row.SEASON_ID === data.season) }
  return (
    <>
      <h3>Dernière apparition</h3>
      <p>
        {last ? `${date(last)} · vs ${last.opponent}` : "Aucun match disponible"}
        {last?.points != null && <strong className={last.points > last.against ? s.green : s.red}>
          {" "}{last.points}–{last.against}
        </strong>}
        {" · "}Saison régulière {data.season}
      </p>
      <Comparison fields={primary} last={last} season={season} />
      <h3>Adresse · saison régulière</h3>
      <div className={s.metrics}>
        {[["FG", "Tirs"], ["FG3", "3 points"], ["FT", "Lancers francs"]].map(([key, label]) =>
          <div key={key}>
            <small>{label}</small><b>{percent(season[key + "_PCT"])}</b>
            {last && <span className={s.green}>Dernier · {last[key + "M"] ?? "—"}/{last[key + "A"] ?? "—"}</span>}
            <span>{season[key + "M"] ?? "—"} / {season[key + "A"] ?? "—"} par match</span>
          </div>)}
      </div>
      <details open><summary>Zones de tir</summary><Court zones={zones} /></details>
      <details><summary>Ballons perdus, fautes, rebonds et +/−</summary>
        <Comparison fields={extra} last={last} season={season} />
      </details>
      <details><summary>Statistiques avancées · saison</summary>
        <dl>{[["TS_PCT", "True shooting"], ["USG_PCT", "Utilisation"], ["OFF_RATING", "Rating offensif"],
          ["DEF_RATING", "Rating défensif"], ["NET_RATING", "Net rating"]].map(([k, label]) =>
          <div key={k}><dt>{label}</dt><dd>{k.endsWith("_PCT") ? percent(advanced?.[k]) : advanced?.[k] ?? "—"}</dd></div>)}</dl>
      </details>
    </>
  )
}

function GameLog({ games }) {
  const [expanded, setExpanded] = useState(false)
  if (!games.length) return <p>Aucune apparition disponible.</p>
  return <>
    <h3>Derniers matchs joués</h3>
    <div className={s.tableWrap}><table>
      <thead><tr>{["Date", "Adv.", "Score", ...primary, "Tirs", "+/−"].map(k => <th key={k}>{k}</th>)}</tr></thead>
      <tbody>{games.slice(0, expanded ? 10 : 5).map(g =>
        <tr key={g.Game_ID}>
          <th>{date(g).slice(0, 5)}</th><td>{g.opponent}</td>
          <td className={g.points > g.against ? s.green : s.red}>{g.points != null ? `${g.points}–${g.against}` : g.WL}</td>
          {primary.map(k => <td key={k}>{g[k]}</td>)}
          <td>{g.FGM}/{g.FGA}</td><td>{g.PLUS_MINUS}</td>
        </tr>)}</tbody>
    </table></div>
    {games.length > 5 && <button className={s.more} onClick={() => setExpanded(!expanded)}>
      Afficher {expanded ? 5 : games.length} matchs
    </button>}
  </>
}

function Career({ seasons = [] }) {
  const [metric, setMetric] = useState("PTS")
  if (!seasons.length) return <p>Aucune saison disponible.</p>
  const max = Math.max(1, ...seasons.map(row => row[metric]))
  return <>
    <h3>Évolution par saison</h3>
    <p>Moyennes par match · saison régulière</p>
    <nav>{primary.map(key => <button key={key} aria-pressed={metric === key}
      onClick={() => setMetric(key)}>{key}</button>)}</nav>
    {seasons.map(row => <div key={row.SEASON_ID} className={s.trend}>
      <span>{row.SEASON_ID}</span><small>{row.TEAM_ABBREVIATION}</small>
      <div><i style={{width: 100 * row[metric] / max + "%"}} /></div>
      <b>{row[metric]}</b>
    </div>)}
  </>
}

export default function PlayerStats({ data, player }) {
  const [tab, setTab] = useState("Aperçu")
  return <>
    <nav className={s.tabs} aria-label="Statistiques du joueur">
      {["Aperçu", "Matchs", "Carrière"].map(name =>
        <button key={name} onClick={() => setTab(name)} aria-pressed={tab === name}>{name}</button>)}
    </nav>
    <section key={tab} className={s.section}>
      {tab === "Aperçu" && <Overview data={data} player={player} />}
      {tab === "Matchs" && <GameLog games={data.games} />}
      {tab === "Carrière" && <Career seasons={data.career} />}
    </section>
  </>
}
