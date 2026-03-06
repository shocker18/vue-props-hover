<script setup lang="ts">
defineProps<{
  title: string
  count?: number
  isActive: boolean
}>()
</script>

<template>
  <div>{{ title }}</div>
</template>
