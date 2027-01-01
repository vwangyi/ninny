import {
  getBranchOid,
  getBranchSubject,
  getCommitPatchId,
  getCommitTree,
  getCommits,
  getLocalBranches,
  getMergeBase,
  getRangePatchId,
  getRemoteRefs,
  getTree,
  getWorktreeBranches,
  isAncestor,
} from './git.mjs';

const PROTECTED_BRANCHES = new Set(['dev', 'main']);
const targetEvidenceCache = new Map();

async function getTargetEvidence(mergeBase, dev, devOid) {
  const cacheKey = `${mergeBase}:${devOid}`;
  if (targetEvidenceCache.has(cacheKey)) {
    return targetEvidenceCache.get(cacheKey);
  }

  const commits = await getCommits(`${mergeBase}..refs/heads/${dev}`);
  const patchIds = new Set();
  const trees = new Set();
  for (const sha of commits) {
    const [patchId, tree] = await Promise.all([
      getCommitPatchId(sha),
      getCommitTree(sha),
    ]);
    if (patchId) patchIds.add(patchId);
    if (tree) trees.add(tree);
  }

  const evidence = { patchIds, trees };
  targetEvidenceCache.set(cacheKey, evidence);
  return evidence;
}

async function classifyBranch(branch, dev, devOid, remoteRefs, occupied) {
  if (PROTECTED_BRANCHES.has(branch.name) || occupied.has(branch.name)) {
    return null;
  }
  if (!branch.upstream || !branch.upstream.startsWith('refs/remotes/')) {
    return null;
  }
  // 远程追踪分支仍然存在时，不能进入清理列表。
  if (remoteRefs.has(branch.upstream)) return null;

  const branchRef = `refs/heads/${branch.name}`;
  if (await isAncestor(branchRef, `refs/heads/${dev}`)) {
    return {
      kind: 'confirmed',
      reason: '分支提交已经是 dev 的祖先',
    };
  }

  const mergeBase = await getMergeBase(`refs/heads/${dev}`, branchRef);
  if (!mergeBase) return null;
  const evidence = await getTargetEvidence(mergeBase, dev, devOid);
  const commits = await getCommits(`${mergeBase}..${branchRef}`);

  if (commits.length > 0) {
    const branchPatchIds = [];
    let allComparable = true;
    for (const sha of commits) {
      const patchId = await getCommitPatchId(sha);
      if (!patchId) {
        allComparable = false;
        break;
      }
      branchPatchIds.push(patchId);
    }
    if (
      allComparable &&
      branchPatchIds.every(patchId => evidence.patchIds.has(patchId))
    ) {
      return {
        kind: 'suspected',
        reason: '疑似 Rebase Merge：提交补丁已在 dev 中',
      };
    }
  }

  const rangePatchId = await getRangePatchId(mergeBase, branchRef);
  if (rangePatchId && evidence.patchIds.has(rangePatchId)) {
    return {
      kind: 'suspected',
      reason: '疑似 Squash Merge：整体补丁已在 dev 中',
    };
  }

  const branchTree = await getTree(branchRef);
  if (evidence.trees.has(branchTree)) {
    return {
      kind: 'suspected',
      reason: '疑似 Squash Merge：最终文件树与 dev 中某提交相同',
    };
  }

  return null;
}

export async function findCleanupCandidates(dev = 'dev') {
  const [branches, remoteRefs, occupied, devOid] = await Promise.all([
    getLocalBranches(),
    getRemoteRefs(),
    getWorktreeBranches(),
    getBranchOid(dev),
  ]);

  const candidates = [];
  for (const branch of branches) {
    const classification = await classifyBranch(
      branch,
      dev,
      devOid,
      remoteRefs,
      occupied,
    );
    if (!classification) continue;
    candidates.push({
      name: branch.name,
      oid: branch.oid,
      subject: await getBranchSubject(branch.name),
      ...classification,
    });
  }

  candidates.sort((left, right) => left.name.localeCompare(right.name));
  return {
    confirmed: candidates.filter(item => item.kind === 'confirmed'),
    suspected: candidates.filter(item => item.kind === 'suspected'),
  };
}
