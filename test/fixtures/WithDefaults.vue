<script setup lang="ts">
withDefaults(defineProps<{
  title?: string
  count?: number
}>(), {
  title: 'Hello',
  count: 42
})
</script>

<template>
  <div>{{ title }}</div>
</template>
