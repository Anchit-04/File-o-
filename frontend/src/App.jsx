import { createContext, useContext, useState, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/Login'
import Register from './pages/Register'
import FileExplorer from './pages/FileExplorer'
import Workspace from './pages/Workspace'

const AuthContext = createContext(null)

export function useAuth() {
  return useContext(AuthContext)
}

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('token'))
  const [user, setUser] = useState(null)

  useEffect(() => {
    if (token) {
      localStorage.setItem('token', token)
    } else {
      localStorage.removeItem('token')
    }
  }, [token])

  const logout = () => {
    setToken(null)
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ token, setToken, user, setUser, logout }}>
      <BrowserRouter>
        <div className="scan-line-overlay" />
        <Routes>
          <Route path="/login" element={<LoginPageWrapper />} />
          <Route path="/register" element={<RegisterPageWrapper />} />
          <Route path="/files" element={<FileExplorerPageWrapper />} />
          <Route path="/workspace/:fileId" element={<WorkspacePageWrapper />} />
          <Route path="/" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthContext.Provider>
  )
}

function LoginPageWrapper() {
  const { token } = useAuth()
  return token ? <Navigate to="/files" /> : <Login />
}

function RegisterPageWrapper() {
  const { token } = useAuth()
  return token ? <Navigate to="/files" /> : <Register />
}

function FileExplorerPageWrapper() {
  const { token } = useAuth()
  return token ? <FileExplorer /> : <Navigate to="/login" />
}

function WorkspacePageWrapper() {
  const { token } = useAuth()
  return token ? <Workspace /> : <Navigate to="/login" />
}