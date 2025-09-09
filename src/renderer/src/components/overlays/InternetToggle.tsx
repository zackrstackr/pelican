import React, { useState } from 'react'

export default function InternetToggle() {
  const [online, setOnline] = useState(true)
  return (
    <button onClick={() => setOnline(v => !v)} className="px-2 py-1 text-xs rounded bg-gray-800 hover:bg-gray-700 border border-gray-700">
      {online ? 'Online' : 'Offline'}
    </button>
  )
}

