import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../App'

export default function Register() {
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const { setToken } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (password !== confirmPassword) {
      setError('Passwords do not match')
      return
    }

    try {
      const response = await fetch('/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ username, email, password }),
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.detail || 'Registration failed')
      }

      const formData = new URLSearchParams()
      formData.append('username', username)
      formData.append('password', password)

      const loginResponse = await fetch('/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: formData,
      })

      const data = await loginResponse.json()
      setToken(data.access_token)
      navigate('/files')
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
          &gt; NEW USER REGISTRATION_
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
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
              &gt; EMAIL:
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input-retro w-full"
              required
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

          <div>
            <label className="block text-neon-blue mb-2 text-sm">
              &gt; CONFIRM PASSWORD:
            </label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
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
            &gt; REGISTER_
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-retro-white">
          ALREADY REGISTERED?{' '}
          <Link to="/login" className="text-neon-blue hover:underline">
            LOGIN_
          </Link>
        </p>
      </div>
    </div>
  )
}