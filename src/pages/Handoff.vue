<script setup lang="ts">
import { computed, ref } from 'vue'
import { exportHandoff } from '../core/exports'
import { meta, rowTime } from '../core/workspace'
import { useWorkspace, workspace } from '../store'
import { MAX_RUNS } from '../core/capacity'
import ResultPanel from '../components/ResultPanel.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const selected = ref('')
const note = ref('')
const error = ref('')
const run = computed(() => app.state.runs.find(row => row.id === selected.value) ?? app.state.runs[0])
const signed = computed(() => app.state.handoffs.find(item => item.runId === run.value?.id))
const archives = computed(() => app.state.archives)
function choose(id: string) {
  selected.value = id
  note.value = ''
  error.value = ''
}
function isSigned(runId: string) {
  return app.state.handoffs.some(handoff => handoff.runId === runId)
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[3]" hint="检查输入快照和演算结论，签发并导出交接凭证。已签发留底受容量保护。" />
    <div v-if="run" class="work-grid">
      <div class="result-stack">
        <section class="panel"><h2>演算历史（{{ app.state.runs.length }}/{{ MAX_RUNS }} 份完整记录）</h2><div class="run-list">
          <button v-for="row in app.state.runs" :key="row.id" class="run-choice" :aria-pressed="run.id === row.id" @click="choose(row.id)">
            <strong>{{ row.scenario }}
              <StatusPill :tone="isSigned(row.id) ? 'good' : 'neutral'">{{ isSigned(row.id) ? '已签发' : '待签发' }}</StatusPill>
            </strong>
            <small>{{ rowTime(row.at) }} · {{ row.pointCount ?? row.inputs.length }} 个同名点</small>
          </button>
        </div></section>
        <section class="panel">
          <div class="actions"><h2>交接凭证</h2><StatusPill :tone="signed ? 'good' : 'neutral'">{{ signed ? '已签发' : '待签发' }}</StatusPill></div>
          <p v-if="signed" class="signed-note">{{ signed.note }}<br /><small>{{ rowTime(signed.at) }}</small></p>
          <label v-else class="field"><span>交接说明</span><textarea v-model="note" rows="3" :disabled="app.state.role !== 'reviewer'" /></label>
          <div class="actions action-row">
            <AppButton v-if="!signed" primary :disabled="app.state.role !== 'reviewer'" @click="error = workspace.sign(run.id, note)">{{ meta.handoff }}</AppButton>
            <AppButton :disabled="!signed || app.state.role === 'reader'" @click="exportHandoff(run, signed)">导出凭证</AppButton>
          </div>
          <p v-if="error" class="feedback" role="alert">{{ error }}</p>
          <p v-if="!signed && app.state.role !== 'reviewer'">请切换到复核员签发。</p>
        </section>
        <section class="panel" data-testid="archive-ledger">
          <h2>存档去向台账</h2>
          <p v-if="!archives.length" class="muted-hint">暂无移出记录，三份完整留档都在平板上。</p>
          <ul v-else class="archive-list">
            <li v-for="entry in archives" :key="entry.runId">
              <div class="actions" style="justify-content:space-between">
                <strong>{{ entry.scenario }}</strong>
                <StatusPill tone="warn">已移出平板</StatusPill>
              </div>
              <p>去向：{{ entry.destination }}</p>
              <p class="muted-hint">{{ entry.reason }}</p>
              <small>腾出于 {{ rowTime(entry.archivedAt) }} · 原演算 {{ rowTime(entry.at) }}</small>
            </li>
          </ul>
        </section>
      </div>
      <ResultPanel :result="run.result" />
    </div>
    <section v-else class="empty">暂无结果。<RouterLink class="app-link" to="/workbench">前往{{ meta.modules[2] }}</RouterLink></section>
  </main>
</template>
