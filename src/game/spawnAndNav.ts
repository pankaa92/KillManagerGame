import * as THREE from 'three';
import { AABB, CombatEntrance, FLOOR_HEIGHTS } from './world';

const GRID_MIN_X = -12.6;
const GRID_MAX_X = 12.6;
const GRID_MIN_Z = -12.6;
const GRID_MAX_Z = 10.8;
const CELL_SIZE = 1.2;
const COLS = Math.floor((GRID_MAX_X - GRID_MIN_X) / CELL_SIZE) + 1; // 22
const ROWS = Math.floor((GRID_MAX_Z - GRID_MIN_Z) / CELL_SIZE) + 1; // 20

const _proj = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();

export interface NavPoint {
  x: number;
  z: number;
}

export interface FrontBias {
  px: number;
  pz: number;
  fwdX: number;
  fwdZ: number;
}

export class FloorNavMesh {
  private grids = new Map<number, Uint8Array>();
  private colliders: AABB[];

  constructor(colliders: AABB[]) {
    this.colliders = colliders;
  }

  private getOrBuildGrid(floor: number): Uint8Array {
    let grid = this.grids.get(floor);
    if (grid) return grid;

    grid = new Uint8Array(COLS * ROWS);
    for (let r = 0; r < ROWS; r++) {
      const wz = GRID_MIN_Z + r * CELL_SIZE;
      for (let c = 0; c < COLS; c++) {
        const wx = GRID_MIN_X + c * CELL_SIZE;
        grid[r * COLS + c] = this.collidesCell(wx, wz, floor, 0.45) ? 0 : 1;
      }
    }
    this.grids.set(floor, grid);
    return grid;
  }

  public invalidateFloor(floor: number): void {
    this.grids.delete(floor);
  }

  private collidesCell(x: number, z: number, floor: number, radius: number): boolean {
    for (const col of this.colliders) {
      if (col.disabled) continue;
      if (col.floor !== -1 && col.floor !== floor) continue;
      if (
        x + radius > col.minX &&
        x - radius < col.maxX &&
        z + radius > col.minZ &&
        z - radius < col.maxZ
      ) {
        return true;
      }
    }
    return false;
  }

  private toGrid(x: number, z: number): { c: number; r: number } {
    const c = THREE.MathUtils.clamp(Math.round((x - GRID_MIN_X) / CELL_SIZE), 0, COLS - 1);
    const r = THREE.MathUtils.clamp(Math.round((z - GRID_MIN_Z) / CELL_SIZE), 0, ROWS - 1);
    return { c, r };
  }

  private toWorld(c: number, r: number): NavPoint {
    return {
      x: GRID_MIN_X + c * CELL_SIZE,
      z: GRID_MIN_Z + r * CELL_SIZE,
    };
  }

  public isWalkable(x: number, z: number, floor: number): boolean {
    if (x < GRID_MIN_X - 0.5 || x > GRID_MAX_X + 0.5 || z < GRID_MIN_Z - 0.5 || z > GRID_MAX_Z + 0.5) {
      return false;
    }
    if (this.collidesCell(x, z, floor, 0.45)) return false;
    const grid = this.getOrBuildGrid(floor);
    const { c, r } = this.toGrid(x, z);
    return grid[r * COLS + c] === 1;
  }

  public findNearestWalkable(x: number, z: number, floor: number): NavPoint | null {
    const grid = this.getOrBuildGrid(floor);
    const start = this.toGrid(x, z);
    if (grid[start.r * COLS + start.c] === 1) {
      return this.toWorld(start.c, start.r);
    }

    for (let rad = 1; rad <= 5; rad++) {
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          const nc = start.c + dc;
          const nr = start.r + dr;
          if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
          if (grid[nr * COLS + nc] === 1) {
            return this.toWorld(nc, nr);
          }
        }
      }
    }
    return null;
  }

  /**
   * Fast A* pathfinding across floor grid.
   * When frontBias is supplied, adds a cost penalty to nodes behind the player
   * so hostiles approach from the front combat hemisphere whenever practical.
   */
  public findPath(
    floor: number,
    startX: number,
    startZ: number,
    goalX: number,
    goalZ: number,
    frontBias?: FrontBias,
  ): NavPoint[] {
    const grid = this.getOrBuildGrid(floor);
    const s = this.toGrid(startX, startZ);
    const g = this.toGrid(goalX, goalZ);

    let startIdx = s.r * COLS + s.c;
    if (grid[startIdx] === 0) {
      const nw = this.findNearestWalkable(startX, startZ, floor);
      if (!nw) return [];
      const ns = this.toGrid(nw.x, nw.z);
      startIdx = ns.r * COLS + ns.c;
    }

    let goalIdx = g.r * COLS + g.c;
    if (grid[goalIdx] === 0) {
      const nw = this.findNearestWalkable(goalX, goalZ, floor);
      if (!nw) return [];
      const ng = this.toGrid(nw.x, nw.z);
      goalIdx = ng.r * COLS + ng.c;
    }

    if (startIdx === goalIdx) return [this.toWorld(goalIdx % COLS, Math.floor(goalIdx / COLS))];

    const total = COLS * ROWS;
    const gScore = new Float32Array(total);
    gScore.fill(1e9);
    const cameFrom = new Int32Array(total);
    cameFrom.fill(-1);
    const closed = new Uint8Array(total);
    const open: number[] = [startIdx];
    gScore[startIdx] = 0;

    const goalC = goalIdx % COLS;
    const goalR = Math.floor(goalIdx / COLS);

    const neighbors = [
      [1, 0, 1],
      [-1, 0, 1],
      [0, 1, 1],
      [0, -1, 1],
      [1, 1, 1.414],
      [-1, 1, 1.414],
      [1, -1, 1.414],
      [-1, -1, 1.414],
    ];

    let iterations = 0;
    while (open.length > 0 && iterations < 550) {
      iterations++;
      let bestPos = 0;
      let bestF = 1e9;
      for (let i = 0; i < open.length; i++) {
        const idx = open[i];
        const c = idx % COLS;
        const r = Math.floor(idx / COLS);
        const f = gScore[idx] + Math.hypot(c - goalC, r - goalR);
        if (f < bestF) {
          bestF = f;
          bestPos = i;
        }
      }

      const current = open[bestPos];
      open.splice(bestPos, 1);
      if (current === goalIdx) {
        const path: NavPoint[] = [];
        let cur = goalIdx;
        while (cur !== -1 && cur !== startIdx) {
          path.push(this.toWorld(cur % COLS, Math.floor(cur / COLS)));
          cur = cameFrom[cur];
        }
        path.reverse();
        return path;
      }
      closed[current] = 1;

      const cc = current % COLS;
      const cr = Math.floor(current / COLS);

      for (let n = 0; n < neighbors.length; n++) {
        const nc = cc + neighbors[n][0];
        const nr = cr + neighbors[n][1];
        if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
        const nIdx = nr * COLS + nc;
        if (closed[nIdx] || grid[nIdx] === 0) continue;

        let stepCost = neighbors[n][2];
        if (frontBias) {
          const wx = GRID_MIN_X + nc * CELL_SIZE;
          const wz = GRID_MIN_Z + nr * CELL_SIZE;
          const dx = wx - frontBias.px;
          const dz = wz - frontBias.pz;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.5 && dist < 8.5) {
            const dot = (dx / dist) * frontBias.fwdX + (dz / dist) * frontBias.fwdZ;
            if (dot < -0.1) stepCost += 2.8;
          }
        }

        const tentative = gScore[current] + stepCost;
        if (tentative < gScore[nIdx]) {
          cameFrom[nIdx] = current;
          gScore[nIdx] = tentative;
          if (!open.includes(nIdx)) open.push(nIdx);
        }
      }
    }
    return [];
  }
}

export interface SpawnValidationParams {
  floor: number;
  playerPos: THREE.Vector3;
  playerYaw: number;
  camYaw: number;
  camera: THREE.PerspectiveCamera;
  entrances: CombatEntrance[];
  navMesh: FloorNavMesh;
  collidesAt: (x: number, z: number, floor: number, radius: number) => boolean;
  cameraCollisionMeshes: THREE.Object3D[];
  raycaster: THREE.Raycaster;
  excludeEntranceId?: string;
}

export interface ValidatedSpawnCandidate {
  entrance?: CombatEntrance;
  spawnPos: THREE.Vector3;
  entryPos: THREE.Vector3;
  score: number;
  distance: number;
}

/**
 * Forward-Facing Spawn Validator:
 * - Primary reference: Camera forward vector (-sin(camYaw), -cos(camYaw))
 * - Also checks Supriti's forward direction, viewing cone, camera frustum,
 *   line of sight, NavMesh connectivity, and collision clearance.
 * - Rejects points behind the player or inside personal space (< 7.0m),
 *   preferring visible doorways/corridors 10-25m ahead.
 */
export function selectForwardSpawnPoint(
  params: SpawnValidationParams,
): ValidatedSpawnCandidate | null {
  const {
    floor,
    playerPos,
    playerYaw,
    camYaw,
    camera,
    entrances,
    navMesh,
    collidesAt,
    cameraCollisionMeshes,
    raycaster,
    excludeEntranceId,
  } = params;

  const fy = FLOOR_HEIGHTS[floor] ?? 0.06;
  const camFwdX = -Math.sin(camYaw);
  const camFwdZ = -Math.cos(camYaw);
  const playerFwdX = Math.sin(playerYaw);
  const playerFwdZ = Math.cos(playerYaw);

  camera.updateMatrixWorld(true);
  const floorEntrances = entrances.filter((e) => e.floor === floor);

  const candidates: ValidatedSpawnCandidate[] = [];

  const evaluateCandidate = (
    spawnVec: THREE.Vector3,
    entryVec: THREE.Vector3,
    entrance?: CombatEntrance,
  ) => {
    const dx = entryVec.x - playerPos.x;
    const dz = entryVec.z - playerPos.z;
    const dist = Math.hypot(dx, dz);

    // 1. Personal-space & range filter: never < 7.0m, prefer 10-25m ahead
    if (dist < 7.0 || dist > 30) return;

    // 2. Forward-facing cone check using Camera forward as primary reference
    const dirX = dx / dist;
    const dirZ = dz / dist;
    const camDot = dirX * camFwdX + dirZ * camFwdZ;
    const playerDot = dirX * playerFwdX + dirZ * playerFwdZ;

    // Reject anything behind or outside forward viewing cone (~72 deg half-angle)
    if (camDot < 0.30) return;
    // Also never spawn directly behind Supriti's body
    if (playerDot < -0.15) return;

    // 3. Collision & NavMesh checks
    if (collidesAt(entryVec.x, entryVec.z, floor, 0.5)) return;
    if (collidesAt(spawnVec.x, spawnVec.z, floor, 0.45)) return;
    if (!navMesh.isWalkable(entryVec.x, entryVec.z, floor)) return;

    const pathToPlayer = navMesh.findPath(floor, entryVec.x, entryVec.z, playerPos.x, playerPos.z);
    if (pathToPlayer.length === 0) return;

    // 4. Camera visibility (frustum) check
    _proj.set(entryVec.x, fy + 1.3, entryVec.z).project(camera);
    const onScreen =
      _proj.z > 0 && _proj.z < 1 && Math.abs(_proj.x) <= 0.96 && Math.abs(_proj.y) <= 0.96;
    if (!onScreen) return;

    // 5. Line-of-sight check from camera to entrance arrival point
    _rayOrigin.copy(camera.position);
    _rayDir.set(entryVec.x, fy + 1.35, entryVec.z).sub(_rayOrigin);
    const losDist = _rayDir.length();
    if (losDist > 0.5) {
      _rayDir.divideScalar(losDist);
      raycaster.set(_rayOrigin, _rayDir);
      raycaster.near = 0.4;
      raycaster.far = losDist - 0.65;
      const hits = raycaster.intersectObjects(cameraCollisionMeshes, false);
      if (hits.length > 0) return;
    }

    // Score prefers: 10-25m sweet spot, dead-ahead in viewing cone, and designated doorway
    const distScore = dist >= 10 && dist <= 25 ? 35 - Math.abs(dist - 15.5) : 14 - Math.abs(dist - 10);
    const coneScore = camDot * 45 + Math.max(0, playerDot) * 12;
    const doorBonus = entrance ? 25 : 0;
    const varietyPenalty = entrance && entrance.id === excludeEntranceId ? -18 : 0;

    candidates.push({
      entrance,
      spawnPos: spawnVec.clone(),
      entryPos: entryVec.clone(),
      score: distScore + coneScore + doorBonus + varietyPenalty,
      distance: dist,
    });
  };

  // Pass A: Designated visible doorways & corridor entrances
  for (const ent of floorEntrances) {
    evaluateCandidate(ent.spawnPos, ent.entryPos, ent);
  }

  // Pass B: Forward NavMesh tactical positions (if doorway angles are blocked by a pillar)
  if (candidates.length === 0) {
    for (const distTry of [18, 14, 11, 22, 8.5]) {
      for (const angleOff of [0, -0.32, 0.32, -0.62, 0.62]) {
        const ang = camYaw + angleOff;
        const tx = playerPos.x - Math.sin(ang) * distTry;
        const tz = playerPos.z - Math.cos(ang) * distTry;
        const nw = navMesh.findNearestWalkable(tx, tz, floor);
        if (!nw) continue;
        const pt = new THREE.Vector3(nw.x, fy, nw.z);
        evaluateCandidate(pt, pt, undefined);
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0];
}
