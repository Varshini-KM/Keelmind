const MEMORY_LABEL_MAP = {
  kv_c_postgres_only: 'Postgres Only',
  kv_c_eu_only: 'EU Only',
  kv_c_budget_200: 'Budget < $200/mo',
  kv_c_no_third_party_auth: 'First-Party Auth Only',
  kv_c_no_redis: 'No Redis',
  kv_restored_c_no_redis: 'No Redis',
  kv_audit_c_no_redis: 'No Redis',
  kv_v2_ingest_slo: 'Throughput Target',
  sum_s1_arch: 'Session 1 Summary',
  sum_v2_db_api: 'Database & API Summary',
  sum_v3_caching: 'Caching Summary',
  sum_v4_deploy: 'Deployment Summary',
}

function isOpaqueNumericOrHexId(value) {
  return (
    /^\d+$/.test(value) ||
    /^[0-9a-f]{6,}$/i.test(value) ||
    /^(?:\d+_[0-9a-f]{4,}|item_\d+)$/i.test(value)
  )
}

export function formatMemoryLabel(id, fallbackLabel = 'Pinned Rule') {
  if (!id) return fallbackLabel
  const clean = String(id).trim()
  if (MEMORY_LABEL_MAP[clean]) {
    return MEMORY_LABEL_MAP[clean]
  }

  let stripped = clean
  let prev = null
  while (stripped !== prev) {
    prev = stripped
    stripped = stripped.replace(/^(kv|sum|disc|restored|audit|exp|pin|trim|c)_/i, '')
  }

  if (!stripped || isOpaqueNumericOrHexId(stripped)) {
    if (/^sum_/i.test(clean)) return 'Session Summary'
    if (/^disc_/i.test(clean)) return 'Dropped Context'
    return fallbackLabel
  }

  return stripped
    .split('_')
    .filter((word) => word && !isOpaqueNumericOrHexId(word))
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ') || fallbackLabel
}

export function formatMessageLabel(msgId) {
  if (!msgId) return ''
  const match = String(msgId).match(/^msg_0*(\d+)$/i)
  if (match) {
    return `Msg #${match[1]}`
  }
  return String(msgId)
}
