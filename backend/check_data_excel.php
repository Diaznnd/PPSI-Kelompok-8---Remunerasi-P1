<?php

require 'vendor/autoload.php';

use PhpOffice\PhpSpreadsheet\IOFactory;

$file = 'docs/data semua dosen dan tendik.xlsx';
$spreadsheet = IOFactory::load($file);
$sheet = $spreadsheet->getActiveSheet();

echo "Sheet Name: " . $sheet->getTitle() . "\n\n";
$highestColumn = $sheet->getHighestColumn();
$highestRow = $sheet->getHighestRow();
echo "Columns: A to $highestColumn\n";
echo "Rows: 1 to $highestRow\n\n";

// Print headers
echo "Headers (Row 1):\n";
$colIndex = 1;
while ($colIndex <= 15) {
    $col = \PhpOffice\PhpSpreadsheet\Cell\Coordinate::stringFromColumnIndex($colIndex);
    $val1 = $sheet->getCell($col . '1')->getValue();
    echo "$col: '$val1'\n";
    $colIndex++;
}

echo "\n\nSample Data (Row 2-4):\n";
for ($row = 2; $row <= min(4, $highestRow); $row++) {
    echo "\nRow $row:\n";
    $colIndex = 1;
    while ($colIndex <= 10) {
        $col = \PhpOffice\PhpSpreadsheet\Cell\Coordinate::stringFromColumnIndex($colIndex);
        $value = $sheet->getCell($col . $row)->getValue();
        $displayValue = is_string($value) ? substr($value, 0, 50) : $value;
        echo "  $col: " . var_export($displayValue, true) . "\n";
        $colIndex++;
    }
}
