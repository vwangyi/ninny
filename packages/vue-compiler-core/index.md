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

基础是 compiler-core
前端是compiler-dom 服务端是compiler-ssr
compiler-sfc是专门处理.vue单文件
