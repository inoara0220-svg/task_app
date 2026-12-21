import { useEffect, useState } from 'react'

function App() {
  const [status, setStatus] = useState('確認中…')

  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL}/health`, { credentials: 'include' })
      .then(async (res) => {
        const body = await res.text()
        setStatus(`${res.status} ${body}`)
      })
      .catch(() => setStatus('API につながらない'))
  }, [])

  return <p>API: {status}</p>
}

export default App
