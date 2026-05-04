import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../App'

export default function Login() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const { setToken } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    const formData = new URLSearchParams()
    formData.append('username', username)
    formData.append('password', password)

    try {
      const response = await fetch('/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: formData,
      })

      const data = await response.json()
      
      if (!response.ok) {
        throw new Error(data.detail || 'Login failed')
      }

      // Save token FIRST, then wait a moment before navigating
      localStorage.setItem('token', data.access_token)
      setToken(data.access_token)
      console.log('Token saved, waiting...')
      
      // Small delay to ensure localStorage is synced
      setTimeout(() => {
        console.log('Navigating to /files')
        navigate('/files')
      }, 100)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-retro-black p-4">
      <div className="w-full max-w-md bento-box p-8">
        <h1 className="text-4xl font-pixel text-neon-blue mb-2 text-center">
          RETRO-SYNC
        </h1>
        <p className="text-retro-white mb-8 text-center text-sm">
          &gt; ENTER CREDENTIALS_
        </p>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label className="block text-neon-blue mb-2 text-sm">
              &gt; USERNAME:
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="input-retro w-full"
              required
              autoFocus
            />
          </div>

          <div>
            <label className="block text-neon-blue mb-2 text-sm">
              &gt; PASSWORD:
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input-retro w-full"
              required
            />
          </div>

          {error && (
            <div className="text-red-500 text-sm border border-red-500 p-2">
              ERROR: {error}
            </div>
          )}

          <button type="submit" className="button-retro w-full">
            &gt; AUTHENTICATE_
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-retro-white">
          NEW USER?{' '}
          <Link to="/register" className="text-neon-blue hover:underline">
            REGISTRATION_
          </Link>
        </p>
      </div>
    </div>
  )
}