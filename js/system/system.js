/* Out of context — central animation director.
 * Owns registration, compatibility, priorities, resource locks and lifecycle.
 * Individual effects remain in their own modules.
 */
(() => {
  "use strict";

  const TYPES = Object.freeze({ ADP: "ADP", ADT: "ADT", ADS: "ADS" });
  const registry = new Map();
  const active = new Map();
  const locks = new Map();
  const queue = [];
  let sequence = 0;

  const normalize = (spec) => ({
    id: String(spec.id || ""),
    type: TYPES[spec.type] ? spec.type : TYPES.ADP,
    resources: [...new Set(spec.resources || [])],
    conflictsWith: [...new Set(spec.conflictsWith || [])],
    compatibleWith: spec.compatibleWith ? [...spec.compatibleWith] : null,
    priority: Number.isFinite(spec.priority) ? spec.priority : (spec.type === TYPES.ADT ? 100 : spec.type === TYPES.ADS ? 60 : 10),
    preempt: spec.preempt === true,
    queue: spec.queue === true,
    onStop: typeof spec.onStop === "function" ? spec.onStop : null,
    metadata: spec.metadata || null
  });

  const Registry = Object.freeze({
    register(id, descriptor = {}) {
      if (!id || registry.has(id)) return false;
      registry.set(id, Object.freeze({ ...descriptor, id }));
      return true;
    },
    get(id) { return registry.get(id) || null; },
    list() { return [...registry.values()]; }
  });

  const CompatibilityManager = Object.freeze({
    inspect(incoming) {
      const conflicts = [];
      for (const current of active.values()) {
        if (incoming.compatibleWith?.includes(current.type) || current.compatibleWith?.includes(incoming.type)) continue;
        const named = incoming.conflictsWith.includes(current.id) || current.conflictsWith.includes(incoming.id);
        const shared = incoming.resources.some((resource) => current.resources.includes(resource));
        if (named || shared) conflicts.push(current);
      }
      return { allowed: conflicts.length === 0, conflicts };
    }
  });

  const PriorityManager = Object.freeze({
    canPreempt(incoming, current) {
      return incoming.preempt && incoming.priority > current.priority;
    }
  });

  const LockManager = Object.freeze({
    acquire(record) {
      for (const resource of record.resources) {
        if (!locks.has(resource)) locks.set(resource, new Set());
        locks.get(resource).add(record.token);
      }
    },
    release(record) {
      for (const resource of record.resources) {
        const owners = locks.get(resource);
        owners?.delete(record.token);
        if (owners?.size === 0) locks.delete(resource);
      }
    },
    ownerCount(resource) { return locks.get(resource)?.size || 0; },
    snapshot() { return [...locks.entries()].map(([resource, owners]) => ({ resource, owners: owners.size })); }
  });

  function stopRecord(record, reason = "completed") {
    if (!record || !active.has(record.id)) return false;
    active.delete(record.id);
    LockManager.release(record);
    record.state = reason;
    try { record.onStop?.(reason); } catch (error) { console.error("Animation cleanup failed:", error); }
    flushQueue();
    window.dispatchEvent(new CustomEvent("ooc:animationend", { detail: { id: record.id, type: record.type, reason } }));
    return true;
  }

  const LifecycleManager = Object.freeze({
    stop(id, reason) { return stopRecord(active.get(id), reason); },
    stopAll(reason = "disposed") { [...active.values()].forEach((record) => stopRecord(record, reason)); },
    get(id) { return active.get(id) || null; },
    snapshot() { return [...active.values()].map(({ id, type, resources, priority, state }) => ({ id, type, resources: [...resources], priority, state })); }
  });

  function grant(spec) {
    const inspection = CompatibilityManager.inspect(spec);
    if (!inspection.allowed) {
      const canReplace = inspection.conflicts.every((current) => PriorityManager.canPreempt(spec, current));
      if (!canReplace) return null;
      inspection.conflicts.forEach((current) => stopRecord(current, "preempted"));
    }

    const record = {
      ...spec,
      token: ++sequence,
      state: "running",
      release(reason = "completed") { return stopRecord(record, reason); }
    };
    active.set(record.id, record);
    LockManager.acquire(record);
    window.dispatchEvent(new CustomEvent("ooc:animationstart", { detail: { id: record.id, type: record.type, resources: [...record.resources] } }));
    return Object.freeze({
      id: record.id,
      type: record.type,
      release: record.release,
      get active() { return active.has(record.id); }
    });
  }

  function flushQueue() {
    if (!queue.length) return;
    for (let index = 0; index < queue.length;) {
      const item = queue[index];
      const lease = grant(item.spec);
      if (!lease) { index += 1; continue; }
      queue.splice(index, 1);
      item.resolve(lease);
    }
  }

  function request(specInput) {
    const spec = normalize(specInput || {});
    if (!spec.id) return Promise.resolve(null);
    if (!registry.has(spec.id)) Registry.register(spec.id, { type: spec.type, resources: spec.resources });
    const existing = active.get(spec.id);
    if (existing) return Promise.resolve(null);
    const lease = grant(spec);
    if (lease) return Promise.resolve(lease);
    if (!spec.queue) return Promise.resolve(null);
    return new Promise((resolve) => {
      queue.push({ spec, resolve });
      queue.sort((a, b) => b.spec.priority - a.spec.priority);
    });
  }

  function requestNow(specInput) {
    const spec = normalize(specInput || {});
    if (!spec.id || active.has(spec.id)) return null;
    if (!registry.has(spec.id)) Registry.register(spec.id, { type: spec.type, resources: spec.resources });
    return grant(spec);
  }

  function cancelQueued(id) {
    for (let i = queue.length - 1; i >= 0; i -= 1) {
      if (queue[i].spec.id === id) {
        queue[i].resolve(null);
        queue.splice(i, 1);
      }
    }
  }

  const api = Object.freeze({
    types: TYPES,
    register: Registry.register,
    request,
    requestNow,
    cancelQueued,
    stop: LifecycleManager.stop,
    stopAll: LifecycleManager.stopAll,
    getState() {
      return Object.freeze({
        registered: Registry.list().length,
        active: LifecycleManager.snapshot(),
        queued: queue.map(({ spec }) => ({ id: spec.id, type: spec.type, priority: spec.priority })),
        locks: LockManager.snapshot()
      });
    },
    managers: Object.freeze({ registry: Registry, compatibility: CompatibilityManager, priority: PriorityManager, locks: LockManager, lifecycle: LifecycleManager })
  });

  window.OutOfContextAnimations = api;
  window.dispatchEvent(new CustomEvent("ooc:animationcentralready"));
})();