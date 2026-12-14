'use strict';

const V3Save = (() => {
  const KEY = 'two-squares-infinity-v3';
  const SCHEMA_VERSION = 3;
  const WORLD_GEN_VERSION = 4;
  const GALLERY_GEN_VERSION = 21;
  const sources = [
    [KEY, 3], ['two-squares-infinity-v21', 21], ['two-squares-infinity-v2', 2], ['two-squares-mvp-v1', 1],
  ];
  const modeNames = ['speed', 'proun', 'artwork', ...['gravity','orbits','architectonics','broadway','darkness','fracture','light','fugue']];
  const maxCoordinate = 1e9;
  const maskLimit = 4096;
  const maskLifetime = 600;
  const dynamicLimit = 256;
  const saveLimit = 1024 * 1024;
  const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const number = (value, fallback = 0, min = 0, max = Number.MAX_SAFE_INTEGER) =>
    Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
  const integer = (...args) => Math.floor(number(...args));
  const isMode = value => modeNames.includes(value);
  const allowedKey = key => key !== '__proto__' && key !== 'constructor' && key !== 'prototype';

  function point(value) {
    if (!Number.isFinite(value?.x) || !Number.isFinite(value?.y)) return null;
    return {
      x: number(value.x, 0, -maxCoordinate, maxCoordinate),
      y: number(value.y, 0, -maxCoordinate, maxCoordinate),
    };
  }

  // Bounded JSON copies keep runtime objects detached from their last committed snapshot.
  function copy(value, depth = 6, budget = { left: 1024 }) {
    if (--budget.left < 0) return undefined;
    if (value === null || typeof value === 'boolean') return value;
    if (typeof value === 'string') return value.slice(0, 256);
    if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
    if (!depth || typeof value !== 'object') return undefined;
    if (Array.isArray(value)) {
      return value.slice(0, 256).map(item => copy(item, depth - 1, budget) ?? null);
    }
    const result = {};
    for (const key of Object.keys(value).slice(0, 128)) {
      if (!allowedKey(key) || key.length > 128 || budget.left <= 0) continue;
      const item = copy(value[key], depth - 1, budget);
      if (item !== undefined) result[key] = item;
    }
    return result;
  }

  function masks(stored, time, compatible) {
    const taken = {};
    const visit = {};
    if (!compatible || !isRecord(stored.taken)) return { taken, visit };
    const savedVisits = isRecord(stored.visit) ? stored.visit : {};
    const entries = [];
    for (const [key, mask] of Object.entries(stored.taken)) {
      if (!/^-?\d{1,9},-?\d{1,9}$/.test(key) || !Number.isInteger(mask) || mask <= 0 || mask >= 2 ** 18) continue;
      const lastVisit = number(savedVisits[key], time, 0, time);
      if (time - lastVisit < maskLifetime) entries.push({ key, mask, lastVisit });
    }
    if (entries.length > maskLimit) entries.sort((a, b) => b.lastVisit - a.lastVisit);
    for (const { key, mask, lastVisit } of entries.slice(0, maskLimit)) {
      taken[key] = mask;
      visit[key] = lastVisit;
    }
    return { taken, visit };
  }

  function dynamicPatches(value, compatible) {
    const result = {};
    if (!compatible || !isRecord(value)) return result;
    const entries = Object.entries(value).filter(([id, patch]) => allowedKey(id) && id.length <= 128 && isRecord(patch));
    if (entries.length > dynamicLimit) entries.sort((a, b) => number(b[1].updated) - number(a[1].updated));
    for (const [id, patch] of entries.slice(0, dynamicLimit)) result[id] = copy(patch, 4, { left: 128 });
    return result;
  }

  function mechanics(value) {
    if (!Array.isArray(value)) return [];
    return [...new Set(value.filter(name => typeof name === 'string' && name.length > 0 && name.length <= 64))].slice(0, 64);
  }

  function worldSnapshot(value, generation, version) {
    const stored = isRecord(value) ? value : {};
    const compatible = generation === WORLD_GEN_VERSION;
    const time = number(stored.time);
    const total = integer(stored.total);
    const x = number(stored.x, 768, -maxCoordinate, maxCoordinate);
    const y = number(stored.y, 768, -maxCoordinate, maxCoordinate);
    const zoneCount = version === SCHEMA_VERSION ? 24 : 9;
    const visited = Array.isArray(stored.visited) ? stored.visited : [0];
    const gallery = Array.isArray(stored.gallery) ? stored.gallery : [];
    const result = {
      x, y,
      kind: (stored.kind ?? stored.hero) === 'black' ? 'black' : 'red',
      energy: integer(stored.energy, 0, 0, 9),
      total, boost: number(stored.boost, 0, 0, 9), time, distance: number(stored.distance),
      visited: [...new Set(visited.filter(id => Number.isInteger(id) && id >= 0 && id < zoneCount))],
      ...masks(stored, time, compatible),
      dynamic: dynamicPatches(stored.dynamic, compatible),
      record: { speed: integer(stored.record?.speed), proun: integer(stored.record?.proun) },
      sound: stored.sound !== false, music: stored.music !== false,
      haptic: stored.haptic !== false, effects: stored.effects !== false,
      tutorial: stored.tutorial === true || total > 10,
      gallery: gallery.filter(level => Number.isSafeInteger(level) && level > 0).slice(-200),
      galleryGenVersion: integer(stored.galleryGenVersion, GALLERY_GEN_VERSION, 1),
      worldGenVersion: generation,
    };
    if (Number.isSafeInteger(stored.seed)) result.seed = stored.seed >>> 0;
    const companion = point(stored.companion);
    if (companion) result.companion = companion;
    return result;
  }

  function anchorSnapshot(value, mode) {
    const start = point(value);
    if (!start) return null;
    const portal = point(value.portal);
    if (portal) {
      portal.mode = isMode(value.portal.mode) ? value.portal.mode : mode;
      const id = value.portal.id;
      if ((typeof id === 'string' && id.length > 0 && id.length <= 128) || Number.isSafeInteger(id)) portal.id = id;
      start.portal = portal;
    }
    if(typeof value.npcId==='string'&&/^npc:-?\d+,-?\d+$/.test(value.npcId)){start.npcId=value.npcId;start.npcElapsed=number(value.npcElapsed,0,0,30);}
    const companion = point(value.companion);
    if (companion) start.companion = companion;
    return start;
  }

  function lockSnapshot(value) {
    const center = point(value);
    if (!center || !isMode(value.mode) || !Number.isFinite(value.until)) return null;
    return { ...center, mode: value.mode, until: number(value.until), left: value.left === true };
  }

  function modeSnapshot(mode, value, version) {
    if (!isRecord(value)) return null;
    const result = copy(value, 6, { left: mode === 'artwork' ? 2048 : 512 });
    const fields = mode === 'speed' ? ['score', 'rowIndex', 'streak', 'hits', 'lives', 'lane', 'boost'] : ['level', 'completed', 'score'];
    for (const key of fields) {
      if (!(key in result)) continue;
      if (!Number.isFinite(result[key])) delete result[key];
      else result[key] = integer(result[key], 0, key === 'level' ? 1 : 0);
    }
    if (mode === 'proun' && version === 2) {
      // The three hit slots still represent progress, but old ground coordinates and paths differ.
      delete result.shot;
      delete result.landing;
      delete result.target;
      delete result.transition;
    }
    return result;
  }

  function campaignWorld(value) {
    const zones = isRecord(value.zones) ? value.zones : {};
    const exploration = [zones[0], zones[1]];
    let collected = 0;
    let elapsed = 0;
    for (const state of exploration) {
      if (Array.isArray(state?.taken)) collected += state.taken.filter(dot => dot === true).length;
      elapsed += number(state?.elapsed);
    }
    return {
      kind: value.kind, sound: value.sound,
      total: collected, time: elapsed,
      visited: exploration.flatMap((state, index) => isRecord(state) ? [index] : []),
    };
  }

  function normalize(value, version, generation) {
    const stored = isRecord(value) ? value : {};
    const mode = isMode(stored.mode) ? stored.mode : 'world';
    const world = worldSnapshot(stored.world || (version === 1 ? campaignWorld(stored) : {}), generation, version);
    if (version === 2) world.tutorial = true;
    const modes = {};
    for (const name of modeNames) {
      const saved = modeSnapshot(name, stored.modes?.[name], version);
      if (saved) modes[name] = saved;
    }
    if (mode !== 'world') {
      const active = modeSnapshot(mode, stored.portal, version);
      if (active) modes[mode] = active;
    }
    return {
      schemaVersion: SCHEMA_VERSION, worldGenVersion: generation,
      world, mode, portal: mode === 'world' ? null : modeSnapshot(mode, modes[mode], version),
      anchor: mode === 'world' ? null : anchorSnapshot(stored.anchor, mode), modes,
      seenMechanics: mechanics(stored.seenMechanics),
      portalLock: lockSnapshot(stored.portalLock),
      npcLock: Number.isFinite(stored.npcLock?.until)?{until:number(stored.npcLock.until,0,0,world.time+3)}:null,
    };
  }

  function load(storage) {
    for (const [key, version] of sources) {
      try {
        const raw = storage?.getItem(key);
        if (!raw) continue;
        const value = JSON.parse(raw);
        if (!isRecord(value) || version === 3 && value.schemaVersion !== SCHEMA_VERSION) continue;
        if (!isRecord(value.world) && !(version === 1 && (isRecord(value.zones) || value.kind === 'red' || value.kind === 'black'))) continue;
        const generation = version === 3
          ? integer(value.worldGenVersion ?? value.world?.worldGenVersion, WORLD_GEN_VERSION, 1)
          : version;
        return normalize(value, version, generation);
      } catch {
        // A bad or inaccessible record cannot prevent trying an older readable save.
      }
    }
    return normalize({}, SCHEMA_VERSION, WORLD_GEN_VERSION);
  }

  function write(storage, value) {
    try {
      if (!storage || !isRecord(value?.world)) return false;
      const generation = integer(value.worldGenVersion ?? value.world.worldGenVersion, WORLD_GEN_VERSION, 1);
      const data = normalize(value, SCHEMA_VERSION, generation);
      data.worldGenVersion = data.world.worldGenVersion = WORLD_GEN_VERSION;
      const json = JSON.stringify(data);
      if (json.length * 2 > saveLimit) return false;
      // Callers pass the last safe world state during entry and the active mode during exit.
      // The visual transition itself is deliberately omitted from the atomic record.
      storage.setItem(KEY, json);
      return true;
    } catch {
      return false;
    }
  }

  return { KEY, SCHEMA_VERSION, WORLD_GEN_VERSION, load, write };
})();

if (typeof module !== 'undefined') module.exports = V3Save;
