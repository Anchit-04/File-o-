import { useState, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../App'

export default function Workspace() {
  const { fileId } = useParams()
  const navigate = useNavigate()
  const { logout } = useAuth()
  
  const [content, setContent] = useState('')
  const [filename, setFilename] = useState('')
  const [versions, setVersions] = useState([])
  const [conflicts, setConflicts] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')
  const [showConflict, setShowConflict] = useState(false)
  const [conflictVersion, setConflictVersion] = useState(null)
  const [selectedVersion, setSelectedVersion] = useState(null)

  const isNew = fileId === 'new'

  useEffect(() => {
    if (!isNew) {
      fetchFileData()
    } else {
      setLoading(false)
    }
  }, [fileId])

  const fetchFileData = async () => {
    try {
      const token = localStorage.getItem('token')
      const response = await fetch(`/sync/files/${fileId}/versions`, {
        headers: { 'Authorization': `Bearer ${token}` },
      })

      if (!response.ok) throw new Error('Failed to fetch file')
      const data = await response.json()
      setVersions(data.versions)
      setFilename(fileId)
      
      const latestNonConflict = data.versions.find(v => !v.is_conflict)
      if (latestNonConflict) {
        if (latestNonConflict.content) {
          setContent(latestNonConflict.content)
        } else {
          setContent(`// File: ${latestNonConflict.filename}\n// Version: ${latestNonConflict.version_number}\n// Created by: ${latestNonConflict.username || 'unknown'}\n`)
        }
        setSelectedVersion(latestNonConflict)
      }

      const conflictVersions = data.versions.filter(v => v.is_conflict)
      if (conflictVersions.length > 0) {
        setConflicts(conflictVersions)
        setConflictVersion(conflictVersions[0])
        setShowConflict(true)
      }
    } catch (err) {
      setStatus(`ERROR: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  const handleCommit = async () => {
    if (!filename && isNew) {
      setStatus('ERROR: Please enter a filename')
      return
    }

    setSaving(true)
    setStatus('&gt; CHECKING STATUS...')

    try {
      const token = localStorage.getItem('token')
      const fileIdToUse = isNew ? filename : fileId

      const encoder = new TextEncoder()
      const hashBuffer = await crypto.subtle.digest('SHA-256', encoder.encode(content))
      const hashArray = Array.from(new Uint8Array(hashBuffer))
      const sha256Hash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('')

      const versionNumber = versions.length > 0 
        ? Math.max(...versions.map(v => v.version_number)) + 1 
        : 1

      const checkResponse = await fetch('/sync/status', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          file_id: fileIdToUse,
          local_hash: sha256Hash,
          version_number: versionNumber - 1,
        }),
      })

      const checkData = await checkResponse.json()
      setStatus(`&gt; ${checkData.message}`)

      if (checkData.action === 'skip') {
        return
      }

      const uploadResponse = await fetch('/sync/upload', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          file_id: fileIdToUse,
          filename: isNew ? filename : versions[0]?.filename || fileId,
          sha256_hash: sha256Hash,
          file_size: content.length,
          version_number: versionNumber,
          content: content,
        }),
      })

      const uploadData = await uploadResponse.json()
      
      if (uploadData.status === 'conflict_created') {
        setStatus(`&gt; WARNING: CONFLICT DETECTED - ${uploadData.message}`)
        setConflicts(prev => [...prev, { 
          filename: uploadData.message, 
          version_number: uploadData.version_number,
          created_at: new Date().toISOString()
        }])
      } else {
        setStatus(`&gt; COMMITTED: Version ${uploadData.version_number} saved successfully`)
      }
    } catch (err) {
      setStatus(`ERROR: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-retro-black flex items-center justify-center">
        <div className="text-neon-blue font-pixel text-2xl">
          &gt; LOADING...
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-retro-black p-4">
      {showConflict && conflicts.length > 0 && (
        <div className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4">
          <div className="bento-box max-w-4xl w-full p-6 border-red-500">
            <div className="flex items-center gap-2 mb-4">
              <span className="text-4xl">⚠</span>
              <h2 className="text-3xl font-pixel text-red-500 flash-alert">
                INTEGRITY ALERT
              </h2>
            </div>
            <p className="text-retro-white mb-6">
              CONFLICT DETECTED IN FILE: {filename}
            </p>
            
            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="bento-box p-4">
                <h3 className="font-pixel text-neon-blue mb-2">CURRENT VERSION</h3>
                <div className="text-sm font-terminal text-retro-white">
                  <p>Version: {versions[0]?.version_number}</p>
                  <p>Hash: {versions[0]?.sha256_hash?.substring(0, 32)}...</p>
                  <p>User: {versions[0]?.username}</p>
                  <p>Date: {versions[0]?.created_at?.replace('T', ' ').substring(0, 19)}</p>
                </div>
              </div>
              <div className="bento-box p-4 border-red-500">
                <h3 className="font-pixel text-red-500 mb-2">CONFLICT VERSION</h3>
                <div className="text-sm font-terminal text-retro-white">
                  <p>Version: {conflictVersion?.version_number}</p>
                  <p>Hash: {conflictVersion?.sha256_hash?.substring(0, 32)}...</p>
                  <p>User: {conflictVersion?.username}</p>
                  <p>Date: {conflictVersion?.created_at?.replace('T', ' ').substring(0, 19)}</p>
                </div>
              </div>
            </div>

            <div className="flex gap-4">
              <button 
                onClick={() => setShowConflict(false)}
                className="button-retro flex-1"
              >
                &gt; ACKNOWLEDGE_
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="max-w-6xl mx-auto">
        <div className="flex justify-between items-center mb-4">
          <Link to="/files" className="button-retro text-sm">
            &lt; BACK_
          </Link>
          <h1 className="text-2xl font-pixel text-neon-blue">
            RETRO-SYNC // WORKSPACE
          </h1>
          <button onClick={logout} className="button-retro text-sm">
            LOGOUT_
          </button>
        </div>

        {isNew && (
          <div className="mb-4">
            <label className="block text-neon-blue mb-2 font-pixel">
              &gt; FILENAME:
            </label>
            <input
              type="text"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              placeholder="document.txt"
              className="input-retro w-full"
            />
          </div>
        )}

        <div className="bento-box p-4 mb-4">
          <div className="flex justify-between items-center mb-4">
            <h3 className="font-pixel text-neon-blue">VERSIONS:</h3>
            <select 
              value={selectedVersion?.id || ''}
              onChange={(e) => {
                const v = versions.find(x => x.id === parseInt(e.target.value))
                if (v) {
                  setSelectedVersion(v)
                  setContent(v.content || '')
                }
              }}
              className="input-retro"
            >
              {versions.map(v => (
                <option key={v.id} value={v.id}>
                  v{v.version_number} - {v.username || 'unknown'} - {v.created_at?.replace('T', ' ').substring(0, 16)}
                </option>
              ))}
            </select>
          </div>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="// Enter document content..."
            className="w-full h-96 bg-transparent text-retro-white font-terminal p-4 resize-none outline-none"
            disabled={saving}
          />
        </div>

        <div className="flex justify-between items-center">
          <div className={`font-pixel text-sm ${
            status.includes('WARNING') || status.includes('ERROR') 
              ? 'text-red-500' 
              : 'text-neon-blue'
          }`}>
            {status || '&gt; READY_'}
          </div>
          
          <button 
            onClick={handleCommit}
            disabled={saving}
            className="button-retro"
          >
            {saving ? '&gt; COMMITTING...' : '&gt; COMMIT_'}
          </button>
        </div>
      </div>
    </div>
  )
}