/**
 * @jest-environment node
 */
import {
  MAX_WORD_DIGITS, TRANSFORMS, camelCase, constantCase, countText, dropEmptyLines, joinLines, moneyInWords, numberLines, numberToWords, pascalCase,
  removeAccents, reverseLines, sentenceCase, slug, snakeCase, sortLines, splitToLines, tidySpaces, titleCase, transformOf, uniqueLines, words,
} from '@/lib/text-tools'

describe('letters', () => {
  it('takes Vietnamese accents off, however they were typed', () => {
    expect(removeAccents('Tiếng Việt: Đường đi khó, ngã ở NƯỚC ĐỤC')).toBe('Tieng Viet: Duong di kho, nga o NUOC DUC')
    expect(removeAccents('Tiếng Việt'.normalize('NFD'))).toBe('Tieng Viet')
    expect(removeAccents('àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ')).toBe('aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd')
    expect(removeAccents('abc 123 🙂')).toBe('abc 123 🙂')
  })

  it('changes case with Vietnamese letters', () => {
    expect(titleCase('nguyễn văn an, ĐỖ THỊ ánh')).toBe('Nguyễn Văn An, Đỗ Thị Ánh')
    expect(titleCase('ông ấy – "đi" đâu?')).toBe('Ông Ấy – "Đi" Đâu?')
    expect(sentenceCase('XIN CHÀO. ĐÂY LÀ CÂU HAI! còn đây? ừ.\nđầu dòng mới')).toBe('Xin chào. Đây là câu hai! Còn đây? Ừ.\nĐầu dòng mới')
  })
})

describe('identifiers', () => {
  it('splits phrases and identifiers into plain words', () => {
    expect(words('Tên Người_dùngMới')).toEqual(['ten', 'nguoi', 'dung', 'moi'])
    expect(words('parseHTTPResponse2xx')).toEqual(['parse', 'http', 'response2xx'])
    expect(words('  --Đơn hàng #123!  ')).toEqual(['don', 'hang', '123'])
    expect(words('')).toEqual([])
  })

  it('writes every naming style, one line at a time', () => {
    const text = 'Mã đơn hàng\n\nNgày tạo đơn'
    expect(slug(text)).toBe('ma-don-hang\n\nngay-tao-don')
    expect(snakeCase(text)).toBe('ma_don_hang\n\nngay_tao_don')
    expect(camelCase(text)).toBe('maDonHang\n\nngayTaoDon')
    expect(pascalCase(text)).toBe('MaDonHang\n\nNgayTaoDon')
    expect(constantCase(text)).toBe('MA_DON_HANG\n\nNGAY_TAO_DON')
    expect(slug('Bài viết: 10 mẹo "hay" nhất 2026!')).toBe('bai-viet-10-meo-hay-nhat-2026')
  })
})

describe('lines', () => {
  it('sorts the Vietnamese way, numbers by value', () => {
    expect(sortLines('đào\nBưởi\nan\nÁnh\nmục 10\nmục 9\nchanh')).toBe('an\nÁnh\nBưởi\nchanh\nđào\nmục 9\nmục 10')
  })

  it('reverses, removes repeats and empties, tidies, numbers, joins and splits', () => {
    expect(reverseLines('a\nb\nc')).toBe('c\nb\na')
    expect(uniqueLines('a\nb\n a \nB\na\n\n\nc')).toBe('a\nb\nB\n\nc')
    expect(dropEmptyLines('a\n\n  \nb\n')).toBe('a\nb')
    expect(tidySpaces('  a   b\t\tc  \n d')).toBe('a b c\nd')
    expect(numberLines('a\nb')).toBe('1. a\n2. b')
    expect(joinLines(' a \n\nb\nc ')).toBe('a, b, c')
    expect(splitToLines('a, b;c ,, d\ne')).toBe('a\nb\nc\nd\ne')
  })

  it('leaves empty text empty in every transform', () => {
    for (const group of TRANSFORMS) for (const [id, , run] of group.items) expect([id, run('')]).toEqual([id, ''])
    expect(transformOf('slug')?.[1]).toBe('ten-khong-dau')
    expect(transformOf('nope')).toBeUndefined()
  })
})

it('counts what people see', () => {
  expect(countText('')).toEqual({ characters: 0, letters: 0, words: 0, lines: 0, bytes: 0 })
  expect(countText('Xin chào 🙂\nViệt Nam')).toEqual({ characters: 19, letters: 15, words: 4, lines: 2, bytes: 25 })
  expect(countText('Việt'.normalize('NFD')).characters).toBe(4)
  expect(countText('giá 1.250.000đ, giảm 10%').words).toBe(4)
})

describe('numbers in words', () => {
  it('reads the tricky tens and units', () => {
    const cases: [string, string][] = [
      ['0', 'không'], ['1', 'một'], ['5', 'năm'], ['10', 'mười'], ['11', 'mười một'], ['15', 'mười lăm'], ['20', 'hai mươi'], ['21', 'hai mươi mốt'], ['24', 'hai mươi bốn'],
      ['25', 'hai mươi lăm'], ['51', 'năm mươi mốt'], ['55', 'năm mươi lăm'], ['100', 'một trăm'], ['101', 'một trăm linh một'], ['105', 'một trăm linh năm'], ['110', 'một trăm mười'],
      ['111', 'một trăm mười một'], ['115', 'một trăm mười lăm'], ['999', 'chín trăm chín mươi chín'],
    ]
    for (const [n, want] of cases) expect([n, numberToWords(n)]).toEqual([n, want])
  })

  it('reads large numbers group by group, saying the empty hundreds', () => {
    const cases: [string, string][] = [
      ['1000', 'một nghìn'], ['1001', 'một nghìn không trăm linh một'], ['1010', 'một nghìn không trăm mười'], ['2500', 'hai nghìn năm trăm'], ['10000', 'mười nghìn'],
      ['15000', 'mười lăm nghìn'], ['1250000', 'một triệu hai trăm năm mươi nghìn'], ['1005000', 'một triệu không trăm linh năm nghìn'], ['1000000000', 'một tỷ'],
      ['2000000001', 'hai tỷ không trăm linh một'], ['1500000000000', 'một nghìn năm trăm tỷ'], ['1000000000000000', 'một triệu tỷ'],
      ['123456789', 'một trăm hai mươi ba triệu bốn trăm năm mươi sáu nghìn bảy trăm tám mươi chín'],
    ]
    for (const [n, want] of cases) expect([n, numberToWords(n)]).toEqual([n, want])
  })

  it('takes the number however it is written, and refuses what is not one', () => {
    for (const text of ['1.250.000', '1,250,000', '1 250 000', '1250000đ', ' 1.250.000 VND ', '0001250000']) expect([text, numberToWords(text)]).toEqual([text, 'một triệu hai trăm năm mươi nghìn'])
    expect(numberToWords('-15')).toBe('âm mười lăm')
    for (const text of ['', 'abc', '12abc', '1.5', '1,5', '12.34.567', '1..000', '--5', '9'.repeat(MAX_WORD_DIGITS + 1)]) expect([text, numberToWords(text)]).toEqual([text, null])
    expect(numberToWords('9'.repeat(MAX_WORD_DIGITS))).toMatch(/^chín trăm chín mươi chín tỷ .* tỷ .* chín mươi chín$/)
    expect(numberToWords('1000000000000000000')).toBe('một tỷ tỷ')
    expect(numberToWords('1000000002000000003')).toBe('một tỷ không trăm linh hai tỷ không trăm linh ba')
  })

  it('writes an amount as on an invoice', () => {
    expect(moneyInWords('1250000')).toBe('Một triệu hai trăm năm mươi nghìn đồng')
    expect(moneyInWords('5.000.000', true)).toBe('Năm triệu đồng chẵn')
    expect(moneyInWords('0')).toBe('Không đồng')
    expect(moneyInWords('x')).toBeNull()
  })
})
