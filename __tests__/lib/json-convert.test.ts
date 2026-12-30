import { parseJson } from '@/lib/json-format'
import { toCsv, toJsonString, toQueryString, toTypeScript, toYaml, typeName } from '@/lib/json-convert'

const ts = (json: string) => toTypeScript(parseJson(json))
const yaml = (json: string) => toYaml(parseJson(json))
const csv = (json: string, flatten = true) => { const r = toCsv(parseJson(json), flatten); return r.ok ? r.text : `! ${r.reason}` }
const qs = (json: string) => { const r = toQueryString(parseJson(json)); return r.ok ? r.text : `! ${r.reason}` }

describe('toTypeScript', () => {
  it('writes one interface per object, parents first', () => {
    expect(ts('{"id":1,"name":"A","active":true,"note":null,"user":{"email":"a@b.c"}}')).toBe(
`export interface Root {
  id: number
  name: string
  active: boolean
  note: null
  user: User
}

export interface User {
  email: string
}
`)
  })

  it('merges the objects of a list: missing fields become optional, mixed values a union', () => {
    expect(ts('{"items":[{"id":1,"tag":"a"},{"id":"x","price":1.5},{"id":null,"tag":null}]}')).toBe(
`export interface Root {
  items: Item[]
}

export interface Item {
  id: string | number | null
  tag?: string | null
  price?: number
}
`)
  })

  it('names the type of a list after its key, in the singular', () => {
    expect(typeName('order_items', true)).toBe('OrderItem')
    expect(typeName('categories', true)).toBe('Category')
    expect(typeName('addresses', true)).toBe('Address')
    expect(typeName('status', true)).toBe('Status')
    expect(typeName('data', true)).toBe('Data')
    expect(typeName('orderItems')).toBe('OrderItems')
    expect(typeName('họ tên')).toBe('HoTen')
    expect(typeName('Địa-chỉ')).toBe('DiaChi')
    expect(typeName('123abc')).toBe('_123abc')
    expect(typeName('---')).toBe('Item')
    expect(typeName('')).toBe('Item')
  })

  it('quotes keys that are not identifiers', () => {
    expect(ts('{"a b":1,"content-type":"x","1st":true,"$ok":1,"_ok":2,"họ":"A","":0}')).toBe(
`export interface Root {
  "a b": number
  "content-type": string
  "1st": boolean
  $ok: number
  _ok: number
  "họ": string
  "": number
}
`)
  })

  it('handles lists of plain values, mixed lists, empty lists and lists of lists', () => {
    expect(ts('{"a":[1,2],"b":[1,"x",null],"c":[],"d":[[1],[2]],"e":[{"x":1},2],"f":[[{"y":1}]]}')).toBe(
`export interface Root {
  a: number[]
  b: (string | number | null)[]
  c: unknown[]
  d: number[][]
  e: (E | number)[]
  f: F[][]
}

export interface E {
  x: number
}

export interface F {
  y: number
}
`)
  })

  it('gives a list or a lone value at the top a type alias', () => {
    expect(ts('[{"id":1},{"id":2,"x":[]}]')).toBe('export type Root = RootItem[]\n\nexport interface RootItem {\n  id: number\n  x?: unknown[]\n}\n')
    expect(ts('"text"')).toBe('export type Root = string\n')
    expect(ts('[]')).toBe('export type Root = unknown[]\n')
    expect(ts('{}')).toBe('export interface Root {}\n')
  })

  it('shares one interface between places with the same name and shape, and numbers the ones that differ', () => {
    expect(ts('{"a":{"user":{"id":1}},"b":{"user":{"id":2}},"c":{"user":{"name":"x"}}}')).toBe(
`export interface Root {
  a: A
  b: B
  c: C
}

export interface A {
  user: User
}

export interface User {
  id: number
}

export interface B {
  user: User
}

export interface C {
  user: User2
}

export interface User2 {
  name: string
}
`)
  })

  it('counts a key written twice in one object once', () => {
    expect(ts('[{"a":1,"a":"x"},{"a":2}]')).toBe('export type Root = RootItem[]\n\nexport interface RootItem {\n  a: string | number\n}\n')
  })
})

describe('toYaml', () => {
  it('writes nested objects and lists', () => {
    expect(yaml('{"name":"Áo thun","price":1.50,"id":1234567890123456789,"ok":true,"none":null,"tags":["a","b"],"user":{"email":"a@b.c","roles":[]},"items":[{"sku":"A","qty":2},{"sku":"B","opts":{"x":1}}],"empty":{}}')).toBe(
`name: Áo thun
price: 1.50
id: 1234567890123456789
ok: true
none: null
tags:
  - a
  - b
user:
  email: a@b.c
  roles: []
items:
  - sku: A
    qty: 2
  - sku: B
    opts:
      x: 1
empty: {}
`)
  })

  it('quotes strings that YAML would read as something else', () => {
    expect(yaml('["true","No","null","~","123","1.5","","a: b","#x","- a"," lead","trail ","2024-05-01","{a}","*x","it\'s","say \\"hi\\"","a,b"]')).toBe(
`- "true"
- "No"
- "null"
- "~"
- "123"
- "1.5"
- ""
- "a: b"
- "#x"
- "- a"
- " lead"
- "trail "
- "2024-05-01"
- "{a}"
- "*x"
- "it's"
- "say \\"hi\\""
- "a,b"
`)
  })

  it('writes multi-line text as a block', () => {
    expect(yaml('{"a":"line 1\\nline 2","b":"ends\\n","c":["x\\n\\ny\\n\\n"],"d":"tab\\there\\nok"}')).toBe(
`a: |-
  line 1
  line 2
b: |
  ends
c:
  - |+
    x

    y

d: |-
  tab\there
  ok
`)
  })

  it('falls back to a quoted string when a block could not hold the text', () => {
    expect(yaml('[" lead\\nx","x \\ny","x\\r\\ny","\\nx"]')).toBe('- " lead\\nx"\n- "x \\ny"\n- "x\\r\\ny"\n- "\\nx"\n')
  })

  it('quotes odd keys and nests lists in lists', () => {
    expect(yaml('{"a b":1,"x:y":2,"":3,"on":4,"12":5,"list":[[1,2],[],[{"k":"v"}]]}')).toBe(
`a b: 1
"x:y": 2
"": 3
"on": 4
"12": 5
list:
  - - 1
    - 2
  - []
  - - k: v
`)
  })

  it('writes a lone value or an empty document', () => {
    expect(yaml('"x"')).toBe('x\n')
    expect(yaml('42')).toBe('42\n')
    expect(yaml('{}')).toBe('{}\n')
    expect(yaml('[]')).toBe('[]\n')
    expect(yaml('[1,[2,[3]]]')).toBe('- 1\n- - 2\n  - - 3\n')
  })
})

describe('toCsv', () => {
  it('makes a table from a list of objects, with a column for every key seen', () => {
    expect(csv('[{"id":1234567890123456789,"name":"Áo thun","price":1.50},{"id":2,"name":"Quần","size":"L"},{"name":null,"ok":true}]')).toBe(
`id,name,price,size,ok
1234567890123456789,Áo thun,1.50,,
2,Quần,,L,
,,,,true
`)
  })

  it('quotes cells that hold commas, quotes, line breaks or spaces at the ends', () => {
    expect(csv('[{"a":"x,y","b":"say \\"hi\\"","c":"line 1\\nline 2","d":" pad ","e":"plain"}]')).toBe('a,b,c,d,e\n"x,y","say ""hi""","line 1\nline 2"," pad ",plain\n')
    expect(csv('[{"a,b":1,"c\\"d":2}]')).toBe('"a,b","c""d"\n1,2\n')
  })

  it('spreads nested objects over columns and keeps lists as JSON', () => {
    const json = '[{"id":1,"user":{"name":"A","geo":{"lat":1.5}},"tags":["a","b"],"meta":{}},{"id":2,"user":{"name":"B"}}]'
    expect(csv(json)).toBe('id,user.name,user.geo.lat,tags,meta\n1,A,1.5,"[""a"",""b""]",{}\n2,B,,,\n')
    expect(csv(json, false)).toBe('id,user,tags,meta\n1,"{""name"":""A"",""geo"":{""lat"":1.5}}","[""a"",""b""]",{}\n2,"{""name"":""B""}",,\n')
  })

  it('also takes a list of lists and a list of plain values', () => {
    expect(csv('[["a","b"],[1,2],[3]]')).toBe('a,b\n1,2\n3\n')
    expect(csv('[1,"x",null,true]')).toBe('value\n1\nx\n\ntrue\n')
  })

  it('reports the size of the table', () => {
    expect(toCsv(parseJson('[{"a":1,"b":2},{"a":3}]'))).toMatchObject({ ok: true, note: '2 dòng × 2 cột' })
  })

  it('says why when the document is not a table', () => {
    expect(csv('{"a":1}')).toBe('! CSV cần một danh sách (mảng), còn đây là một object.')
    expect(csv('"x"')).toBe('! CSV cần một danh sách (mảng), còn đây chỉ là một giá trị.')
    expect(csv('[]')).toBe('! Mảng rỗng, không có dòng nào để xuất.')
    expect(csv('[{"a":1},2]')).toBe('! Mảng này trộn object với giá trị khác nên không xếp thành bảng được.')
    expect(csv('[{},{}]')).toBe('! Các object trong mảng đều rỗng, không có cột nào.')
  })
})

describe('toJsonString', () => {
  it('escapes the document into one JSON string that reads back as the same document', () => {
    const json = '{ "id": 1234567890123456789, "name": "Lê \\"Tí\\" 🎉", "path": "C:\\\\tmp", "list": [1.0, null] }'
    const text = toJsonString(parseJson(json))
    expect(text).toBe('"{\\"id\\":1234567890123456789,\\"name\\":\\"Lê \\\\\\"Tí\\\\\\" 🎉\\",\\"path\\":\\"C:\\\\\\\\tmp\\",\\"list\\":[1.0,null]}"')
    expect(JSON.parse(text)).toBe('{"id":1234567890123456789,"name":"Lê \\"Tí\\" 🎉","path":"C:\\\\tmp","list":[1.0,null]}')
    expect(toJsonString(parseJson('"x"'))).toBe('"\\"x\\""')
  })
})

describe('toQueryString', () => {
  it('encodes a flat object', () => {
    expect(qs('{"q":"áo thun & quần","page":2,"id":1234567890123456789,"ok":true,"none":null,"a b":"c=d"}')).toBe('q=%C3%A1o%20thun%20%26%20qu%E1%BA%A7n&page=2&id=1234567890123456789&ok=true&none=&a%20b=c%3Dd')
  })

  it('repeats the key for a list of plain values', () => {
    expect(qs('{"tag":["a","b"],"n":[]}')).toBe('tag=a&tag=b')
  })

  it('says why when the object is not flat', () => {
    expect(qs('{"a":{"b":1}}')).toBe('! Khoá "a" chứa object hoặc mảng lồng nhau. Query string chỉ dùng được cho object phẳng.')
    expect(qs('{"a":[[1]]}')).toMatch(/^! Khoá "a"/)
    expect(qs('[1]')).toBe('! Query string cần một object dạng {"khoá": giá trị}.')
    expect(qs('{}')).toBe('! Object rỗng, không có tham số nào.')
  })
})
