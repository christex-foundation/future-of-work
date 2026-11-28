const mysql2Root = new URL('../node_modules/mysql2/', import.meta.url);

function mysql2Url(specifier) {
  if (specifier === 'mysql2/promise') {
    return new URL('promise.js', mysql2Root).href;
  }
  if (specifier === 'mysql2') {
    return new URL('index.js', mysql2Root).href;
  }
  return undefined;
}

export async function resolve(specifier, context, nextResolve) {
  const url = mysql2Url(specifier);
  if (url) {
    return {
      format: 'commonjs',
      shortCircuit: true,
      url,
    };
  }
  return nextResolve(specifier, context);
}
