import { useEffect, useState } from "react"
import TeamCard from "../../components/Teams/TeamCard"
import styles from "./Teams.module.css"

export default function Teams({ teams }) {
  const [lineups, setLineups] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    async function refresh() {
      try {
        const response = await fetch(`${import.meta.env.VITE_API_URL || "http://localhost:8000"}/teams/lineups`, {
          signal: controller.signal,
        })
        if (!response.ok) throw new Error(response.statusText)
        setLineups(await response.json())
      } catch {
        if (!controller.signal.aborted) setLineups(previous => previous ?? {})
      }
    }
    refresh()
    const timer = setInterval(refresh, 900000)
    return () => {
      controller.abort()
      clearInterval(timer)
    }
  }, [])

  const groups = [
    { id: "East", label: "Conférence Est" },
    { id: "West", label: "Conférence Ouest" },
    { id: "unknown", label: "Conférence indisponible" },
  ].map(group => ({
    ...group,
    teams: teams.filter(team => (team.conference || "unknown") === group.id)
      .sort((a, b) => (b.stats?.wins ?? 0) - (a.stats?.wins ?? 0)
        || (a.stats?.losses ?? 0) - (b.stats?.losses ?? 0)
        || a.full_name.localeCompare(b.full_name)),
  })).filter(group => group.teams.length)

  return (
    <>
      <header className={styles.header}>
        <h1 className={styles.title}>NBA Dashboard</h1>
        <p className={styles.subtitle}>{teams.length} franchises · Cinq majeurs · Derniers matchs</p>
        <nav className={styles.links} aria-label="Conférences">
          {groups.map(group => <a key={group.id} href={`#${group.id}`}>{group.label}</a>)}
        </nav>
      </header>
      {groups.map(group => (
        <section key={group.id} id={group.id} className={styles.grid}>
          <h2>{group.label}</h2>
          {group.teams.map((team, index) => (
            <TeamCard key={team.id} team={team} rank={team.stats && index + 1}
              lineup={lineups?.[team.id]} loading={!lineups} />
          ))}
        </section>
      ))}
    </>
  )
}
