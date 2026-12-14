import assert from 'node:assert/strict'
import test from 'node:test'
import { readStrategyEvidence, saveStrategyEvidence } from './strategyEvidence.ts'
import {
  clearResourceLoop, isSessionOnly, readResourceLoop, saveInitialJudgment, saveReviewJudgment,
  touchResource, saveMissionSnapshot, saveMissionStress, reopenMissionAttempt,
} from './resourceLoop.ts'

function blockStorage(t) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() { throw new DOMException('Storage disabled', 'SecurityError') },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
}

test('案例中心：访问存储对象本身被拒绝，不阻断案例列表、不声称证据已保存', t => {
  blockStorage(t)
  assert.deepEqual(readStrategyEvidence(), [])
  assert.deepEqual(saveStrategyEvidence({
    caseId: 'rag-chunking', routeId: 'llm', level: 2, controls: {}, metrics: [],
    summaryText: '缩小切块', updatedAt: '2026-01-01T00:00:00.000Z',
  }), [])
})

test('禁止本机存储时仍能预测、试验、复盘和重开，两个案例的临时记录互不干扰', t => {
  blockStorage(t)
  const id = 'rag-chunking', other = 'context-window-budget'
  const now = '2026-01-01T00:00:00.000Z'
  assert.equal(readResourceLoop(id), undefined)
  saveInitialJudgment(id, '先试小块')
  saveInitialJudgment(other, '另一个判断')
  saveMissionSnapshot(id, { controls: { size: 512 }, metrics: [], savedAt: now })
  saveMissionStress(id, { presetId: 'short', passed: false, ranAt: now })
  touchResource(id, { type: 'paper', id: 'rag' })
  saveReviewJudgment(id, '还要看证据召回')
  const record = readResourceLoop(id)
  assert.equal(isSessionOnly(id), true)
  assert.equal(record.initialJudgment, '先试小块')
  assert.equal(record.reviewJudgment, '还要看证据召回')
  assert.equal(record.resources[0].id, 'rag')
  assert.equal(record.missionAttempt.snapshot.controls.size, 512)
  assert.equal(record.missionAttempt.lastStress.passed, false)
  reopenMissionAttempt(id)
  assert.equal(readResourceLoop(id).initialJudgment, '')
  clearResourceLoop(id)
  assert.equal(readResourceLoop(id), undefined)
  assert.equal(readResourceLoop(other).initialJudgment, '另一个判断')
})
