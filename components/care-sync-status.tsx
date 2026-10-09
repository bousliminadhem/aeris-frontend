export function CareSyncStatus({mode,error}:{mode:"loading"|"live"|"error";error?:string}){
  return <div className={`care-sync-status ${mode}`} role="status"><span/>{mode==="loading"?"Connecting to local demo API…":mode==="live"?"Connected to synthetic MySQL demo · changes are saved":"Account data is unavailable"}{error&&<strong> · {error}</strong>}</div>;
}
