type Levels = {stop:number|null, target:number|null}
type Evidence = {broker:string, observedStop:number|null, observedTarget:number|null}

export function positionLevels(execution:Evidence|null, snapshot:Levels|null|undefined,
  manual:Levels|null|undefined, plan:Levels) {
  if (!execution) return {...plan,inferred:false}
  const indirect = execution.broker === 'e8_terminal'
  function value(key:keyof Levels, initial:number|null) {
    // Direct broker fields explicitly report removal. Missing order matches
    // on E8 Terminal only mean that no unambiguous indication is available.
    if (snapshot && snapshot[key] !== undefined && (!indirect || snapshot[key] !== null))
      return snapshot[key]
    return manual?.[key] ?? plan[key] ?? initial
  }
  return {
    stop:value('stop',execution.observedStop),
    target:value('target',execution.observedTarget),
    inferred:indirect && (snapshot?.stop != null || snapshot?.target != null)
  }
}
