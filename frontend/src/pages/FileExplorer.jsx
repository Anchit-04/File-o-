import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../App'

export default function FileExplorer() {
  const [files, setFiles] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedFile, setSelectedFile] = useState(null)
  const [versions, setVersions] = useState([])
  const { logout, token } = useAuth()

  const fetchFiles = async () => {
    try {
      const storedToken = localStorage.getItem('token')
      const response = await fetch('/sync/files', {
        headers: {
          'Authorization': `Bearer ${storedToken}`,
        },
      })

      if (!response.ok) {
        if (response.status === 401) {
          console.log('Unauthorized - logging out')
          logout()
          return
        }
        throw new Error('Failed to fetch files')
      }

      const data = await response.json()
      setFiles(data.files)
      console.log('Files loaded:', data.files)
    } catch (err) {
      console.error('Error fetching files:', err)
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const fetchVersions = async (fileId) => {
    try {
      const token = localStorage.getItem('token')
      const response = await fetch(`/sync/files/${fileId}/versions`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      })

      if (!response.ok) throw new Error('Failed to fetch versions')

      const data = await response.json()
      setVersions(data.versions)
    } catch (err) {
      console.error(err)
    }
  }

  useEffect(() => {
    fetchFiles()
  }, [])

  const handleFileClick = (file) => {
    if (selectedFile === file.file_id) {
      setSelectedFile(null)
      setVersions([])
    } else {
      setSelectedFile(file.file_id)
      fetchVersions(file.file_id)
    }
  }

  return (
    <div className="min-h-screen bg-retro-black p-4">
      <div className="max-w-6xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-pixel text-neon-blue">
            RETRO-SYNC // FILE EXPLORER
          </h1>
          <button onClick={logout} className="button-retro text-sm">
            &gt; LOGOUT_
          </button>
        </div>

        {loading ? (
          <div className="text-neon-blue text-center">
            &gt; SCANNING DIRECTORY...
          </div>
        ) : error ? (
          <div className="text-red-500 border border-red-500 p-4">
            ERROR: {error}
          </div>
        ) : (
          <div className="bento-box">
            <div className="grid grid-cols-4 gap-4 p-4 border-b-2 border-neon-blue text-neon-blue font-pixel text-xl">
              <div>FILENAME</div>
              <div>VERSION</div>
              <div>OWNER</div>
              <div>SIZE</div>
            </div>

            {files.length === 0 ? (
              <div className="p-4 text-retro-white">
                &gt; NO FILES FOUND_
              </div>
            ) : (
              files.map((file) => (
                <div key={file.file_id}>
                  <div
                    onClick={() => handleFileClick(file)}
                    className="grid grid-cols-4 gap-4 p-4 border-b border-neon-blue/30 cursor-pointer hover:bg-neon-blue/10 transition-colors"
                  >
                    <div className="font-terminal text-retro-white">
                      {selectedFile === file.file_id ? '▸ ' : '▸ '}
                      {file.filename}
                    </div>
                    <div className="font-terminal text-neon-blue">
                      v{file.version_number}
                    </div>
                    <div className="font-terminal text-neon-blue">
                      {file.user_id ? `USER_${file.user_id}` : 'SYSTEM'}
                    </div>
                    <div className="font-terminal text-retro-white">
                      {file.file_size} B
                    </div>
                  </div>

                  {selectedFile === file.file_id && versions.length > 0 && (
                    <div className="bg-neon-blue/10 p-4 border-b border-neon-blue">
                      <h3 className="font-pixel text-neon-blue mb-4">
                        &gt; SYSTEM LOG_ (VERSION HISTORY)
                      </h3>
                      <div className="space-y-2">
                        {versions.map((v) => (
                          <div
                            key={v.id}
                            className="grid grid-cols-4 gap-4 text-sm font-terminal"
                          >
                            <div className={v.is_conflict ? 'text-red-500' : 'text-retro-white'}>
                              {v.is_conflict ? '⚠ CONFLICT' : `v${v.version_number}`}
                            </div>
                            <div className="text-retro-white">
                              {v.username || 'UNKNOWN'}
                            </div>
                            <div className="text-neon-blue">
                              {v.sha256_hash?.substring(0, 16)}...
                            </div>
                            <div className="text-retro-white">
                              {v.created_at?.replace('T', ' ').substring(0, 19)}
                            </div>
                          </div>
                        ))}
                      </div>
                      <Link
                        to={`/workspace/${file.file_id}`}
                        className="inline-block mt-4 button-retro text-sm"
                      >
                        &gt; OPEN IN WORKSPACE_
                      </Link>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        <div className="mt-8 text-center">
          <Link to="/workspace/new" className="button-retro">
            &gt; NEW DOCUMENT_
          </Link>
        </div>
      </div>
    </div>
  )
}