虚拟dom 是 用js对象描述dom。比如 标签名 属性 标签体是什么

DSL语言 vue的template就是DSL
GPL语言 就是js语言

1. 模版 经过 词法分析 语法分析 得到 模版抽象语法树
2. 模板AST 得到 js ast
3. js AST 得到 render函数

```js
const templateAST = parse(template);
const jsAST = transfrom(templateAST);
const render = generate(jsAST);
```

数据响应式是 数据和函数的关联。
数据是响应式数据，比如 ref reactive props data函数。
函数是被监控的函数 比如 模版的render函数 watchEffect watch的第一个参数getter computed的getter。 vue2是Watcher vue3是effect
关联就是指 被监控的函数中需要读取响应式数据的某个属性 这就产生了关联，当响应式数据被修改 被监控的函数就会重新运行。

所以 ref 需要.value

实现原理是 依赖收集 派发更新 defineProperty Proxy

```js
function useDouble(props, propName) {
  const res = compute(() => props[propName] * 2);
  return res;
}
const data = useDouble(props, 'count');
```

readonly shallowReadonly shallowRef() / shallowReactive()
toRef() / toRefs()
customRef
toRef() / toRefs()：用于保持响应性地解构响应式对象。直接解构 reactive() 对象会丢失响应性，而 toRefs() 可以将对象的每个属性转换为 ref，确保解构后依然保持与源对象的响应连接。toRef() 则用于为单个属性创建 ref。

unref() / isRef()：unref() 是一个语法糖，如果传入的是 ref 则返回其 .value，否则返回原值。isRef() 用于判断一个值是否为 ref 对象。

customRef()：创建一个自定义的 ref，允许你显式地控制其依赖追踪和触发更新的行为，常用于实现防抖/节流等高级功能。

triggerRef()：手动触发与 shallowRef 关联的副作用，用于在浅层 ref 的内部属性变更后强制更新。

data()
setup()

---

readonly() / shallowReadonly()
ref / shallowRef() /
reactive / shallowReactive
computed

toRef() / toRefs()
unref() / isRef()
triggerRef()
customRef()

porps
data()
setup()
---

模版 render 函数
watch的第一个参数getter函数，注意watch的第二个参数回调不是被监控的函数 只是一个通知调用的函数，当第一个参数执行就会调用第二个参数回调
数组的方法
