import {test, expect} from 'vitest'
import {displayEntry, writerThoughts, journalText} from './journal-text'

const base={situation:'Limit',thoughts:'Ruhe\n\nLimit\n\nRuhe',intention:null,action:null,reflection:null}
test('legacy combined thoughts are displayed once per entry without changing the source',()=>{
  const rows=[{...base,tradeId:1},{...base,tradeId:2}]
  expect(rows.map(displayEntry)).toEqual(rows.map(row=>({...row,thoughts:'Ruhe'})))
  expect(rows.map(journalText)).toEqual(['Limit\n\nRuhe','Limit\n\nRuhe'])
  expect(rows[0].thoughts).toBe('Ruhe\n\nLimit\n\nRuhe')
})
test('edited summaries retain added text, including a prefix',()=>{
  for(const edited of ['Erst Unsicherheit, dann Ruhe','Ruhe trotz Verlust','Ruhe']){
    expect(writerThoughts('Limit','Ruhe','Limit\n\n'+edited)).toBe(edited)
    expect(displayEntry({...base,thoughts:'Ruhe\n\nLimit\n\n'+edited}).thoughts).toBe(edited)
  }
  expect(writerThoughts('Limit','Ruhe','Neuer Gedanke')).toBe('Ruhe\n\nNeuer Gedanke')
  expect(writerThoughts('Limit',null,'Limit')).toBeNull()
  expect(writerThoughts('Ruhe','Ruhe','Ruhe')).toBeNull()
})
test('multi-paragraph notes, CRLF and meaningful repetitions',()=>{
  const original='Ruhe\n\nRuhe'
  expect(displayEntry({...base,thoughts:original}).thoughts).toBe(original)
  expect(displayEntry({...base,thoughts:'Ruhe\r\n\r\nLimit\r\n\r\nRuhe'}).thoughts).toBe('Ruhe')
  expect(displayEntry({...base,thoughts:original+'\n\nLimit\n\n'+original}).thoughts).toBe(original)
  expect(displayEntry({...base,thoughts:'Kein Limit gesetzt'}).thoughts).toBe('Kein Limit gesetzt')
  expect(displayEntry({...base,thoughts:null}).thoughts).toBeNull()
})
