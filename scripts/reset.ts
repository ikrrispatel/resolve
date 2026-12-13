const origin=process.env.RESOLVE_API_ORIGIN??'http://127.0.0.1:4310';const r=await fetch(new URL('/api/reset',origin),{method:'POST'});if(!r.ok)throw Error('RESET_FAILED');console.log('Durable demo event history reset. Payment history is not altered.');

export {};
