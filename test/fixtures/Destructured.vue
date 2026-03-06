<script setup lang="ts">
const {
  title = 'Untitled',
  count = 10,
  isActive,
  tags = (['vue', 'typescript']),
} = defineProps<{
  title?: string
  count?: number
  isActive: boolean
  tags?: string[]
}>()
</script>

<template>
  <div>{{ title }}</div>
</template>
