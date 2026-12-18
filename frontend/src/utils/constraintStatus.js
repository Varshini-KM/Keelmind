export function getConstraintStatus(constraint, activeVersion) {
  const lossReport = activeVersion?.loss_report || []
  const discarded = activeVersion?.items?.discarded || []

  const reportEntry = lossReport.find((lr) => lr.constraint_id === constraint.id)
  if (reportEntry) {
    if (reportEntry.status === 'silently_dropped') {
      return { status: 'silently_dropped', label: 'Missing', isMissing: true, entry: reportEntry }
    }
    if (reportEntry.status === 'auto_restored') {
      // Auto-restored constraints are restored into kept_verbatim and protected
      return { status: 'auto_restored', label: 'Auto-Restored', isMissing: false, entry: reportEntry }
    }
    if (reportEntry.status === 'manually_restored') {
      return { status: 'verified', label: 'Protected', isMissing: false, entry: reportEntry }
    }
  }

  // Also detect if user manually trimmed a constraint card into Discarded
  const kept = activeVersion?.items?.kept_verbatim || []
  const stillKept = kept.some((kv) => kv.constraint_id === constraint.id)
  const trimmedOut =
    !stillKept &&
    discarded.some(
      (d) =>
        String(d.id || '').includes('disc_trim_') &&
        String(d.id || '').includes(constraint.id)
    )
  if (trimmedOut) {
    return { status: 'silently_dropped', label: 'Missing', isMissing: true, entry: null }
  }

  return { status: 'verified', label: 'Protected', isMissing: false, entry: null }
}

export function getMissingConstraints(activeVersion, constraintLedger) {
  if (!activeVersion) return []
  const ledger = constraintLedger || []
  if (ledger.length > 0) {
    const missingFromLedger = ledger
      .map((c) => ({ constraint: c, ...getConstraintStatus(c, activeVersion) }))
      .filter((item) => item.isMissing)
    if (missingFromLedger.length > 0) {
      return missingFromLedger.map((item) => ({
        constraint_id: item.constraint.id,
        constraint_text: item.constraint.text,
        source_message_ids: item.constraint.source_message_ids || [],
      }))
    }
  }
  return (activeVersion.loss_report || [])
    .filter((lr) => lr.status === 'silently_dropped')
    .map((lr) => ({
      constraint_id: lr.constraint_id,
      constraint_text: lr.constraint_text,
      source_message_ids: lr.source_message_ids || [],
    }))
}

export function getVersionMissingCount(version, constraintLedger) {
  return getMissingConstraints(version, constraintLedger).length
}
