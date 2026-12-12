import { useEffect, useState } from "react"
import { Navigate, Routes, Route } from "react-router-dom"
import Teams from "./pages/Teams/Teams"
import Players from "./pages/Players/Players"
import Navbar from "./components/Shared/Navbar"
import styles from "./pages/Teams/Teams.module.css"

export default function App() {
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    async function refresh() {
      try {
        const response = await fetch(`${import.meta.env.VITE_API_URL || "http://localhost:8000"}/dashboard`, {
          signal: controller.signal,
        })
        if (!response.ok) throw new Error(response.statusText)
        setData(await response.json())
        setFailed(false)
      } catch {
        if (!controller.signal.aborted) setFailed(true)
      }
    }
    refresh()
    const timer = setInterval(refresh, 900000)
    return () => {
      controller.abort()
      clearInterval(timer)
    }
  }, [])

  return (
    <>
      <Navbar />
      <main className={styles.page}>
        {failed && <p role="alert">Actualisation impossible. <button onClick={() => location.reload()}>Réessayer</button></p>}
        {!data && !failed && <p className={styles.loader}>Chargement des données…</p>}
        {data && <>
          <div className={styles.status}>
            Saison {data.season} · {data.stale ? "Dernières données disponibles" : "Mise à jour"} le {new Date(data.updated).toLocaleString("fr-FR")}
            {data.missing.length > 0 && <p>Indisponible · {data.missing.join(", ")}</p>}
          </div>
          <Routes>
            <Route path="/" element={<Navigate to="/teams" replace />} />
            <Route path="/teams" element={<Teams teams={data.teams} />} />
            <Route path="/players" element={<Players teams={data.teams} />} />
          </Routes>
        </>}
      </main>
    </>
  )
}
