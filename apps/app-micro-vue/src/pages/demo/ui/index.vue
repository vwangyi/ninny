<script setup lang="ts">
import { reactive, ref, effect, computed, watch, toRaw } from 'vue';
// import { reactive, ref, effect, computed, watch } from './index.js'

// import { reactive, ref, effect, computed, watch } from './index.js'

const app = document.getElementById('app');
const btn = document.getElementById('btn');

const state = reactive({ value: 1 });
const double = computed(() => {
  console.log('computed');
  return state.value * 2;
});
effect(() => {
  console.log('effect', double.value);
  // app.textContent = `state=${state.value}, double=${double.value}`
});
watch(
  () => state.value,
  (n, o) => {
    console.log(`watch: ${o} -> ${n}`);
  },
);

function handleClick() {
  state.value++;
  console.log('state.value: ', state.value);
}

const obj = { a: 1 };
const state1 = reactive([1, obj, 2]);

console.log('indexof', state1.indexOf(obj), state1, toRaw(state1));
</script>

<template>
  <button @click="handleClick">click</button>
  <div id="app">{{ state }}</div>
</template>
