import { test, expect } from '@playwright/test'

test('storage access denied: cases still open and a draft is not reported as saved', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() { throw new DOMException('Storage disabled', 'SecurityError') },
    })
  })
  await page.goto('/?page=strategy-cases')
  await expect(page.getByRole('heading', { name: '先做决策，再理解算法' })).toBeVisible()
  await page.goto('/?page=strategy-case&case=rag-chunking')
  await expect(page.getByText(/本机存储不可用/)).toBeVisible()
  await page.locator('#prediction-input-rag-chunking').fill('先试较小的块')
  await page.getByRole('button', { name: '保存预测' }).click()
  await page.getByRole('button', { name: '运行测试' }).first().click()
  await page.getByRole('button', { name: '形成策略摘要' }).click()
  await expect(page.getByText(/摘要未保存/)).toBeVisible()
  await expect(page.getByLabel('策略摘要文本')).not.toHaveValue('')
  await expect(page.getByText(/证据已保存为/)).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: '策略案例下一步' })).toHaveCount(0)
})

test('a failed summary write can be retried without losing the current draft or prediction', async ({ page }) => {
  await page.goto('/?page=strategy-case&case=calibration-threshold')
  const prediction = '先比较不同阈值的代价'
  await page.locator('#prediction-input-calibration-threshold').fill(prediction)
  await page.getByRole('button', { name: '保存预测' }).click()
  await page.evaluate(() => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key !== 'genai-strategy-evidence-v2') return write.call(this, key, value)
      Storage.prototype.setItem = write
      throw new DOMException('Full', 'QuotaExceededError')
    }
  })
  const submit = page.getByRole('button', { name: '形成策略摘要' })
  await submit.click()
  await expect(page.getByText(/摘要未保存/)).toBeVisible()
  const draft = await page.getByLabel('策略摘要文本').inputValue()
  await submit.click()
  await expect(page.getByText(/证据已保存为/)).toBeVisible()
  await expect(page.getByLabel('策略摘要文本')).toHaveValue(draft)
  await page.reload()
  await expect(page.getByText(prediction, { exact: true })).toBeVisible()
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('genai-strategy-evidence-v2')))
  expect(saved.find(item => item.caseId === 'calibration-threshold')?.summaryText).toBe(draft)
})
