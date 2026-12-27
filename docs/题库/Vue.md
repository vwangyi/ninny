```js
function useDouble(props, propName) {
  const res = compute(() => props[propName] * 2);
  return res;
}
const data = useDouble(props, 'count');
```
