import { API_BASE_URL } from './config'

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.detail || `Request failed (${res.status})`)
  }
  return data
}

export const api = {
  getState: () => request('/api/state'),
  chat: (payload) =>
    request('/api/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  compact: (payload) =>
    request('/api/compact', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  rollback: (version_id) =>
    request('/api/version/rollback', {
      method: 'POST',
      body: JSON.stringify({ version_id }),
    }),
  branch: (version_id, branch_name) =>
    request('/api/version/branch', {
      method: 'POST',
      body: JSON.stringify({ version_id, branch_name }),
    }),
  merge: (source_branch, target_branch) =>
    request('/api/version/merge', {
      method: 'POST',
      body: JSON.stringify({ source_branch, target_branch }),
    }),
  editContext: (payload) =>
    request('/api/context/edit', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  reset: () =>
    request('/api/reset', {
      method: 'POST',
    }),
  getBenchmarks: () => request('/api/benchmarks'),
  runBenchmarks: (model) =>
    request('/api/benchmarks/run', {
      method: 'POST',
      body: JSON.stringify({ model }),
    }),
}
