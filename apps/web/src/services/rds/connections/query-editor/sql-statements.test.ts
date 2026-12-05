import { describe, expect, it } from 'vitest';

import { dialectOf, splitSqlStatements } from './sql-statements';

describe('splitSqlStatements', () => {
  it('should drop the comment line of the console default text', () => {
    // Arrange
    const text =
      'select * from information_schema.tables;\n# Press run and see the current database tables below';

    // Act
    const statements = splitSqlStatements(text, 'postgres');

    // Assert
    expect(statements).toEqual(['select * from information_schema.tables']);
  });

  it('should split on semicolons outside quotes and comments', () => {
    const text = [
      "select 'a;b' as s;",
      'select "x;y" from t; -- a; comment',
      '/* block; comment */ select 3',
    ].join('\n');

    expect(splitSqlStatements(text, 'postgres')).toEqual([
      "select 'a;b' as s",
      'select "x;y" from t',
      'select 3',
    ]);
  });

  it('should keep doubled quotes and dollar-quoted bodies in PostgreSQL', () => {
    const text =
      "select 'it''s; fine'; create function f() returns int as $$ select 1; $$ language sql";

    expect(splitSqlStatements(text, 'postgres')).toEqual([
      "select 'it''s; fine'",
      'create function f() returns int as $$ select 1; $$ language sql',
    ]);
  });

  it('should treat # as an operator after code in PostgreSQL and as a comment in MySQL', () => {
    expect(splitSqlStatements('select 5 # 3;', 'postgres')).toEqual(['select 5 # 3']);
    // In MySQL the comment hides the semicolon, so both lines are one statement
    expect(splitSqlStatements('select 5 # 3;\nselect 1', 'mysql')).toEqual(['select 5 \nselect 1']);
  });

  it('should honour backslash escapes and backticks in MySQL', () => {
    expect(splitSqlStatements("select 'a\\';b' from `t;1`; select 2", 'mysql')).toEqual([
      "select 'a\\';b' from `t;1`",
      'select 2',
    ]);
  });

  it('should answer no statements for comments and blank lines only', () => {
    expect(splitSqlStatements('-- one\n\n/* two */\n;;', 'postgres')).toEqual([]);
  });
});

describe('dialectOf', () => {
  it('should read MySQL rules for Aurora MySQL and PostgreSQL rules otherwise', () => {
    expect(dialectOf('aurora-mysql')).toBe('mysql');
    expect(dialectOf('aurora-postgresql')).toBe('postgres');
  });
});
