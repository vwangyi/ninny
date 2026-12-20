// 自定义守卫，`形参 is 类型`的语法结构
export const isObject = (val: unknown): val is Record<any, any> => {
  return val !== null && typeof val === 'object';
};

export const isString = (val: unknown): val is string => {
  return typeof val === 'string';
};

export const isFunction = (val: unknown): val is () => void => {
  return typeof val === 'function';
};

export const isArray = Array.isArray;

export const isPromise = <T = any>(val: unknown): val is Promise<T> => {
  return isObject(val) && isFunction(val.then) && isFunction(val.catch);
};
