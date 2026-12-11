<script setup lang="ts">
import { computed, ref } from 'vue'
import { meta } from '../core/workspace'
import { controls, scenarios } from '../domain/controls'
import { useWorkspace, workspace } from '../store'
import { MAX_RUNS } from '../core/capacity'
import type { RunReceipt } from '../core/types'
import FieldInput from '../components/FieldInput.vue'
import ResultPanel from '../components/ResultPanel.vue'
import ScenarioPicker from '../components/ScenarioPicker.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const scenarioIndex = ref(0)
const values = ref({ ...scenarios[0].values })
const excluded = ref<string[]>([])
const error = ref('')
const receipt = ref<RunReceipt>()
const pendingRequestId = ref('')
const batch600 = ref(false)
const run = computed(() => app.state.runs[0])
const capacity = computed(() => ({
  used: app.state.runs.length,
  limit: MAX_RUNS,
  signed: app.state.handoffs.filter(h => app.state.runs.some(r => r.id === h.runId)).length,
}))

function choose(index: number) {
  scenarioIndex.value = index
  values.value = { ...scenarios[index].values }
  error.value = ''
  receipt.value = undefined
  if (scenarios[index].name !== '墙面远看') batch600.value = false
}
function toggle(id: string) {
  excluded.value = excluded.value.includes(id) ? excluded.value.filter(value => value !== id) : [...excluded.value, id]
}

function submit() {
  const selected = app.state.items.filter(item => !excluded.value.includes(item.id)).map(item => item.id)
  // 同一轮交班使用固定幂等键：网络/存储抖动后点“重试”不会重复占位。
  const requestId = pendingRequestId.value || crypto.randomUUID()
  pendingRequestId.value = requestId
  const answer = workspace.run({
    parameters: values.value,
    scenario: scenarios[scenarioIndex.value].name,
    selected,
    requestId,
    replicatePoints: batch600.value ? 600 : undefined,
  })
  receipt.value = answer
  error.value = answer.ok ? '' : (answer.error ?? '')
  if (answer.ok && !answer.reused) pendingRequestId.value = ''
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[2]" hint="选择方案与输入记录，生成可以复核的结果。容量只够三份完整记录。" />
    <div class="work-grid">
      <form class="panel" novalidate @submit.prevent="submit">
        <div class="actions" style="justify-content: space-between">
          <h2 style="margin:0">演算方案</h2>
          <span class="capacity-pill" data-testid="capacity">
            留档 {{ capacity.used }}/{{ capacity.limit }} · 已签发受保护 {{ capacity.signed }}
          </span>
        </div>
        <ScenarioPicker :active="scenarioIndex" @choose="choose" />
        <div class="form-grid compact">
          <FieldInput v-for="field in controls" :key="field.key" :field="field" :value="values[field.key] ?? ''"
            @change="values[field.key] = $event" />
        </div>
        <fieldset class="checklist"><legend>输入记录</legend>
          <label v-for="item in app.state.items" :key="item.id"><input type="checkbox" :checked="!excluded.includes(item.id)" @change="toggle(item.id)" />{{ item.name }}</label>
        </fieldset>
        <label v-if="scenarios[scenarioIndex].name === '墙面远看'" class="batch-toggle">
          <input type="checkbox" v-model="batch600" /> 用同一批 600 个同名点计算（巡展墙面远看）
        </label>
        <div class="actions"><AppButton primary type="submit" :disabled="app.state.role === 'reader'">{{ meta.action }}</AppButton>
          <RouterLink v-if="run" class="app-link" to="/handoff">转到{{ meta.modules[3] }}</RouterLink>
        </div>

        <section v-if="receipt && receipt.ok" class="receipt good" data-testid="receipt" role="status">
          <h3>留档答复</h3>
          <p>等待 {{ receipt.elapsedMs }} ms（预算 250 ms）· 现留档 {{ receipt.capacity.used }}/{{ receipt.capacity.limit }}</p>
          <p v-if="receipt.reused">命中同一笔交班请求，已复用原记录，未重复占位。</p>
          <template v-else-if="receipt.alreadyArchived">
            <p>该请求的原记录已在更早一轮腾出，不重复占位；去向可查：</p>
            <ul>
              <li><strong>{{ receipt.alreadyArchived.scenario }}</strong> → {{ receipt.alreadyArchived.destination }}：{{ receipt.alreadyArchived.reason }}</li>
            </ul>
          </template>
          <template v-else>
            <p v-if="receipt.evicted?.length">为腾出第 {{ receipt.capacity.limit + 1 }} 份位置，已移出：</p>
            <ul v-if="receipt.evicted?.length">
              <li v-for="entry in receipt.evicted" :key="entry.runId">
                <strong>{{ entry.scenario }}</strong> → {{ entry.destination }}：{{ entry.reason }}
              </li>
            </ul>
          </template>
        </section>
        <p v-if="error" class="feedback" role="alert">{{ error }}</p>
      </form>
      <ResultPanel v-if="run" :result="run.result" />
      <section v-else class="panel"><h2>等待演算</h2><p>{{ meta.method }}</p></section>
    </div>
  </main>
</template>
