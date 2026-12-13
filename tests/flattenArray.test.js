const flattenArray = require("../src/flattenArray");

describe("flattenArray", () => {
  test("flattens nested arrays", () => {
    expect(flattenArray([[1, 2, [3]], 4])).toEqual([1, 2, 3, 4]);
  });

  test("handles deeply nested arrays", () => {
    expect(flattenArray([1, [2, [3, [4]]]])).toEqual([1, 2, 3, 4]);
  });

  test("handles empty array", () => {
    expect(flattenArray([])).toEqual([]);
  });

  test("handles negative integers", () => {
    expect(flattenArray([[1, -2, [3]]])).toEqual([1, -2, 3]);
  });

  test("throws error for invalid input type", () => {
    expect(() => flattenArray("not an array")).toThrow(TypeError);
  });

  test("throws error for non-integer values", () => {
    expect(() => flattenArray([1, 2, "3"])).toThrow(TypeError);
  });
});

describe("empty arrays beyond a single empty root", () => {
  test("flattens nested empty arrays to an empty array", () => {
    expect(flattenArray([[]])).toEqual([]);
    expect(flattenArray([[], [[]]])).toEqual([]);
    expect(flattenArray([[[]]])).toEqual([]);
  });

  test("skips empty arrays placed among integers", () => {
    expect(flattenArray([1, [], [2, [[]]], 3])).toEqual([1, 2, 3]);
    expect(flattenArray([[], 0, [], [-4]])).toEqual([0, -4]);
  });
});

describe("deep and irregular nesting", () => {
  test("flattens a chain deeper than the four-level case", () => {
    expect(flattenArray([1, [2, [3, [4, [5]]]]])).toEqual([1, 2, 3, 4, 5]);
  });

  test("flattens sibling branches that nest to different depths", () => {
    expect(flattenArray([[1, [2, 3]], [4, [5, [6]]], 7])).toEqual([
      1, 2, 3, 4, 5, 6, 7,
    ]);
  });

  test("flattens a chain deeper than the call stack allows", () => {
    const depth = 25000;
    let input = 1;
    for (let i = 0; i < depth; i++) {
      input = [input];
    }

    expect(flattenArray(input)).toEqual([1]);
  });

  test("rejects a cycle at the bottom of a deep chain", () => {
    let input = [];
    input.push(input);
    for (let i = 0; i < 25000; i++) {
      input = [input];
    }

    expect(() => flattenArray(input)).toThrow(
      new TypeError("Array must not contain circular references")
    );
  });
});

describe("supported non-array values", () => {
  test("keeps a flat list of integers, including zero and safe bounds", () => {
    expect(
      flattenArray([0, Number.MIN_SAFE_INTEGER, 42, Number.MAX_SAFE_INTEGER])
    ).toEqual([0, Number.MIN_SAFE_INTEGER, 42, Number.MAX_SAFE_INTEGER]);
  });

  test("keeps zero and negative integers inside nested arrays", () => {
    expect(flattenArray([0])).toEqual([0]);
    expect(flattenArray([[-1, 0, [-3]], 4])).toEqual([-1, 0, -3, 4]);
  });

  test("preserves left-to-right order without mutating the input", () => {
    const input = [8, [6, [7]], 5];
    const result = flattenArray(input);

    expect(result).toEqual([8, 6, 7, 5]);
    expect(result).not.toBe(input);
    expect(input).toEqual([8, [6, [7]], 5]);
  });

  test("does not leak values between calls", () => {
    expect(flattenArray([1, [2]])).toEqual([1, 2]);
    expect(flattenArray([3, [4]])).toEqual([3, 4]);
  });
});

describe("values outside the integer contract", () => {
  test.each([
    ["null", null],
    ["undefined", undefined],
    ["a number", 4],
    ["a plain object", { 0: 1, length: 1 }],
  ])("throws TypeError when the root is %s", (_label, value) => {
    expect(() => flattenArray(value)).toThrow(
      new TypeError("Input must be an array")
    );
  });

  test.each([
    ["a fractional number", 1.5],
    ["NaN", NaN],
    ["Infinity", Infinity],
    ["negative Infinity", -Infinity],
    ["null", null],
    ["undefined", undefined],
    ["a boolean", false],
    ["a numeric string", "1"],
    ["a bigint", 1n],
    ["a boxed number", Object(1)],
    ["a typed array", new Int32Array([2])],
    ["a date", new Date(0)],
    ["a function", () => 1],
    ["a symbol", Symbol("1")],
  ])("throws TypeError when a nested value is %s", (_label, value) => {
    expect(() => flattenArray([0, [value]])).toThrow(
      new TypeError("Array must contain only integers or nested arrays")
    );
  });

  test("throws TypeError when a sparse hole is encountered", () => {
    expect(() => flattenArray([1, , 2])).toThrow(
      new TypeError("Array must contain only integers or nested arrays")
    );
  });

  test("throws when a hole inherits an indexed value", () => {
    const proto = [7, 8];
    const input = [1];
    Object.setPrototypeOf(input, proto);
    input.length = 2;

    expect(input[1]).toBe(8);
    expect(Object.hasOwn(input, 1)).toBe(false);
    expect(() => flattenArray(input)).toThrow(
      new TypeError("Array must contain only integers or nested arrays")
    );
    expect(input[0]).toBe(1);
    expect(input).toHaveLength(2);
    expect(Object.getPrototypeOf(input)).toBe(proto);
  });

  test("does not flatten an array inherited through a hole", () => {
    const proto = [[9]];
    const input = [];
    Object.setPrototypeOf(input, proto);
    input.length = 1;

    expect(Array.isArray(input[0])).toBe(true);
    expect(() => flattenArray(input)).toThrow(
      new TypeError("Array must contain only integers or nested arrays")
    );
    expect(proto[0]).toEqual([9]);
  });

  test("does not invoke an inherited getter on a hole", () => {
    let calls = 0;
    const proto = [];
    Object.defineProperty(proto, 0, {
      configurable: true,
      get() {
        calls += 1;
        return 4;
      },
    });
    const input = [];
    Object.setPrototypeOf(input, proto);
    input.length = 1;

    expect(() => flattenArray(input)).toThrow(
      new TypeError("Array must contain only integers or nested arrays")
    );
    expect(calls).toBe(0);
  });

  test("keeps own elements that shadow an inherited index", () => {
    const proto = [7, 8, 9];
    const input = [1, 2, 3];
    Object.setPrototypeOf(input, proto);

    expect(flattenArray(input)).toEqual([1, 2, 3]);
    expect(input[0]).toBe(1);
    expect(input[1]).toBe(2);
    expect(input[2]).toBe(3);
  });
});

describe("values the integer contract keeps", () => {
  test("preserves duplicate integers in encounter order", () => {
    expect(flattenArray([1, [1, [1]], 1])).toEqual([1, 1, 1, 1]);
  });

  test("flattens one integer wrapped many levels deep", () => {
    expect(flattenArray([[[[7]]]])).toEqual([7]);
  });

  test("preserves negative zero distinct from zero", () => {
    const result = flattenArray([-0, [0, [-0]]]);

    expect(result).toHaveLength(3);
    expect(Object.is(result[0], -0)).toBe(true);
    expect(Object.is(result[1], 0)).toBe(true);
    expect(Object.is(result[2], -0)).toBe(true);
  });

  test("flattens array subclasses the same way as plain arrays", () => {
    class IntList extends Array {}
    const inner = new IntList(2, 3);
    const outer = new IntList(1, inner, 4);

    expect(flattenArray(outer)).toEqual([1, 2, 3, 4]);
    expect(outer).toEqual(new IntList(1, inner, 4));
  });
});

describe("circular references", () => {
  test("throws TypeError when an array contains itself", () => {
    const input = [1, 2];
    input.push(input);

    expect(() => flattenArray(input)).toThrow(
      new TypeError("Array must not contain circular references")
    );
    expect(input).toHaveLength(3);
    expect(input[0]).toBe(1);
    expect(input[1]).toBe(2);
    expect(input[2]).toBe(input);
  });

  test("throws TypeError when a nested array refers to an ancestor", () => {
    const inner = [2];
    const outer = [1, inner];
    inner.push(outer);

    expect(() => flattenArray(outer)).toThrow(
      new TypeError("Array must not contain circular references")
    );
  });

  test("flattens a nested array that is reused without forming a cycle", () => {
    const inner = [1, [2]];

    expect(flattenArray([inner, 3, inner])).toEqual([1, 2, 3, 1, 2]);
    expect(inner).toEqual([1, [2]]);
  });
});

describe("optional depth", () => {
  const input = [1, [2, [3, [4]]], 5];

  test("defaults to flattening every level", () => {
    expect(flattenArray(input)).toEqual([1, 2, 3, 4, 5]);
    expect(flattenArray(input, undefined)).toEqual([1, 2, 3, 4, 5]);
    expect(flattenArray(input, Infinity)).toEqual([1, 2, 3, 4, 5]);
  });

  test("matches Array.prototype.flat for dense integer arrays", () => {
    for (const depth of [0, 1, 2, 3, 10, Infinity]) {
      expect(flattenArray(input, depth)).toEqual(input.flat(depth));
    }
  });

  test("stops after the requested number of levels", () => {
    const kept = [4];
    const source = [1, [2, [3, kept]]];

    expect(flattenArray(source, 1)).toEqual([1, 2, [3, kept]]);
    expect(flattenArray(source, 2)).toEqual([1, 2, 3, kept]);
    expect(flattenArray(source, 2)[3]).toBe(kept);
    expect(source).toEqual([1, [2, [3, kept]]]);
  });

  test("depth 0 returns a shallow copy and keeps nested arrays", () => {
    const nested = [2, [3]];
    const source = [1, nested, []];
    const result = flattenArray(source, 0);

    expect(result).toEqual([1, nested, []]);
    expect(result).not.toBe(source);
    expect(result[1]).toBe(nested);
    expect(source).toEqual([1, nested, []]);
  });

  test("flattens empty arrays only up to the depth limit", () => {
    expect(flattenArray([[]], 0)).toEqual([[]]);
    expect(flattenArray([[]], 1)).toEqual([]);
    expect(flattenArray([[], [1, []]], 1)).toEqual([1, []]);
  });

  test("does not validate values nested below the depth limit", () => {
    expect(flattenArray([1, [2, ["nope"]]], 1)).toEqual([1, 2, ["nope"]]);
  });

  test("still rejects a non-integer or hole at a visited level", () => {
    expect(() => flattenArray([1, "x"], 0)).toThrow(
      new TypeError("Array must contain only integers or nested arrays")
    );
    expect(() => flattenArray([1, ["x"]], 1)).toThrow(
      new TypeError("Array must contain only integers or nested arrays")
    );
    expect(() => flattenArray([1, , [2]], 0)).toThrow(
      new TypeError("Array must contain only integers or nested arrays")
    );
  });

  test("does not read an inherited hole past the depth limit", () => {
    let calls = 0;
    const proto = [];
    Object.defineProperty(proto, 1, {
      configurable: true,
      get() {
        calls += 1;
        return 5;
      },
    });
    const nested = [1];
    Object.setPrototypeOf(nested, proto);
    nested.length = 2;

    expect(() => flattenArray([0, nested], 1)).toThrow(
      new TypeError("Array must contain only integers or nested arrays")
    );
    expect(calls).toBe(0);

    const kept = flattenArray([0, nested], 0);
    expect(kept[0]).toBe(0);
    expect(kept[1]).toBe(nested);
    expect(calls).toBe(0);
    expect(nested[0]).toBe(1);
    expect(nested).toHaveLength(2);
  });

  test("does not walk a cycle that sits past the depth limit", () => {
    const inner = [2];
    inner.push(inner);

    const result = flattenArray([1, inner], 0);

    expect(result).toHaveLength(2);
    expect(result[0]).toBe(1);
    expect(result[1]).toBe(inner);
  });

  test("keeps a self-reference that sits on the last flattened level", () => {
    const inner = [2];
    inner.push(inner);

    const result = flattenArray([1, inner], 1);

    expect(result).toHaveLength(3);
    expect(result[0]).toBe(1);
    expect(result[1]).toBe(2);
    expect(result[2]).toBe(inner);
  });

  test("throws when flattening would enter a cycle", () => {
    const cycle = [1];
    cycle.push(cycle);

    expect(() => flattenArray(cycle, 1)).toThrow(
      new TypeError("Array must not contain circular references")
    );

    const inner = [2];
    inner.push(inner);

    expect(() => flattenArray([1, inner], 2)).toThrow(
      new TypeError("Array must not contain circular references")
    );
  });

  test("treats negative zero as depth 0", () => {
    expect(flattenArray([1, [2, [3]]], -0)).toEqual([1, [2, [3]]]);
  });

  test.each([
    ["negative", -1],
    ["fractional", 1.5],
    ["NaN", NaN],
    ["negative Infinity", -Infinity],
    ["a numeric string", "1"],
    ["null", null],
    ["a boolean", true],
    ["a bigint", 1n],
  ])("throws TypeError when depth is %s", (_label, depth) => {
    expect(() => flattenArray([1, [2]], depth)).toThrow(
      new TypeError("Depth must be a non-negative integer or Infinity")
    );
  });

  test("reports a non-array input before an invalid depth", () => {
    expect(() => flattenArray("nope", -1)).toThrow(
      new TypeError("Input must be an array")
    );
  });

  test("flattens a reused nested array up to the depth limit", () => {
    const inner = [1, [2]];

    expect(flattenArray([inner, 3, inner], 1)).toEqual([1, [2], 3, 1, [2]]);
    expect(inner).toEqual([1, [2]]);
  });

  test("does not leak values between limited and full calls", () => {
    expect(flattenArray([1, [2, [3]]], 1)).toEqual([1, 2, [3]]);
    expect(flattenArray([1, [2, [3]]])).toEqual([1, 2, 3]);
  });
});
