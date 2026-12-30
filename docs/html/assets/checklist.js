(function (root) {
  "use strict"

  var KEY = "workplanner-docs:checks"

  function stepKey(runbookId, stepId) {
    return runbookId + ":" + stepId
  }

  function progress(runbook, checks) {
    var total = runbook.steps.length
    var done = 0
    runbook.steps.forEach(function (step) {
      if (checks[stepKey(runbook.id, step.id)]) done++
    })
    return { done: done, total: total, percent: total ? Math.round((done / total) * 100) : 0 }
  }

  function toggle(checks, runbookId, stepId) {
    var next = Object.assign({}, checks)
    var key = stepKey(runbookId, stepId)
    if (next[key]) delete next[key]
    else next[key] = true
    return next
  }

  function resetRunbook(checks, runbookId) {
    var prefix = runbookId + ":"
    var next = {}
    Object.keys(checks).forEach(function (key) {
      if (key.indexOf(prefix) !== 0) next[key] = true
    })
    return next
  }

  function load(storage) {
    try {
      var raw = storage.getItem(KEY)
      var parsed = raw ? JSON.parse(raw) : {}
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {}
    } catch (e) {
      return {}
    }
  }

  function save(storage, checks) {
    try {
      storage.setItem(KEY, JSON.stringify(checks))
      return true
    } catch (e) {
      return false
    }
  }

  root.DocsChecklist = {
    KEY: KEY,
    stepKey: stepKey,
    progress: progress,
    toggle: toggle,
    resetRunbook: resetRunbook,
    load: load,
    save: save,
  }
})(window)
