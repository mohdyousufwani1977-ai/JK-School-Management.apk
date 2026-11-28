package `in`.gov.jk.schoolmaster.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import `in`.gov.jk.schoolmaster.data.local.TeacherAttendanceEntity
import `in`.gov.jk.schoolmaster.data.local.TeacherEntity
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

private enum class ManualSubTab(val label: String) {
    MANUAL("10-Section Manual"),
    JK_HOLIDAYS("J&K Holidays"),
    ATTENDANCE_CALENDAR("Attendance Calendar")
}

private data class NativeManualEntry(
    val id: String,
    val sectionTitle: String,
    val date: String,
    val title: String,
    val details: String,
    val status: String
)

private data class NativeJkHoliday(
    val id: String,
    val date: String,
    val name: String,
    val category: String, // Gazetted | Local | School | Event
    val region: String
)

private val MANUAL_SECTIONS = listOf(
    "Daily Teaching Diary",
    "Teacher Daily Attendance",
    "Lesson Plans",
    "Subject-Wise Teaching Records",
    "Class-Wise Student Progress",
    "Homework & Assignments",
    "School Activities & Events",
    "Monthly Teaching Reports",
    "Inspection Records",
    "Leave Records"
)

@Composable
fun TeachersManualScreen(
    teachers: List<TeacherEntity>,
    teacherAttendance: List<TeacherAttendanceEntity>,
    modifier: Modifier = Modifier
) {
    var activeTab by remember { mutableStateOf(ManualSubTab.MANUAL) }
    var selectedSection by remember { mutableStateOf(MANUAL_SECTIONS.first()) }
    var selectedYear by remember { mutableIntStateOf(2026) }
    var newEntryTitle by remember { mutableStateOf("") }
    var newEntryDetails by remember { mutableStateOf("") }
    var showAddForm by remember { mutableStateOf(false) }

    val todayIso = remember { SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date()) }

    val manualEntries = remember {
        mutableStateListOf(
            NativeManualEntry(
                id = "nat-1",
                sectionTitle = "Daily Teaching Diary",
                date = todayIso,
                title = "Class 8 Science — Crop Production & Management",
                details = "Discussed Kharif & Rabi crops in J&K; practical demonstration completed.",
                status = "Completed"
            ),
            NativeManualEntry(
                id = "nat-2",
                sectionTitle = "Subject-Wise Teaching Records",
                date = todayIso,
                title = "Class 7 Mathematics — Fractions & Decimals",
                details = "Exercises 3.1 to 3.4 completed with board practice.",
                status = "On Track"
            ),
            NativeManualEntry(
                id = "nat-3",
                sectionTitle = "Inspection Records",
                date = todayIso,
                title = "ZEO Academic & Attendance Inspection",
                details = "Verified daily registers, face attendance check-ins, and teaching aids.",
                status = "Complied"
            )
        )
    }

    val jkHolidays = remember {
        mutableStateListOf(
            NativeJkHoliday("jk-1", "2026-01-26", "Republic Day", "Gazetted", "J&K UT"),
            NativeJkHoliday("jk-2", "2026-02-15", "Mahashivratri (Herath)", "Gazetted", "J&K UT"),
            NativeJkHoliday("jk-3", "2026-03-21", "Nauroz / Eid-ul-Fitr", "Gazetted", "J&K UT"),
            NativeJkHoliday("jk-4", "2026-04-14", "Baisakhi & Ambedkar Jayanti", "Gazetted", "J&K UT"),
            NativeJkHoliday("jk-5", "2026-05-27", "Eid-ul-Adha (Eid-uz-Zuha)", "Gazetted", "J&K UT"),
            NativeJkHoliday("jk-6", "2026-06-22", "Mela Kheer Bhawani", "Local", "Kashmir Province"),
            NativeJkHoliday("jk-7", "2026-07-01", "Summer Break Begins", "School", "School"),
            NativeJkHoliday("jk-8", "2026-08-15", "Independence Day", "Gazetted", "J&K UT"),
            NativeJkHoliday("jk-9", "2026-09-05", "Teachers Day Celebration", "Event", "School"),
            NativeJkHoliday("jk-10", "2026-10-02", "Mahatma Gandhi Jayanti", "Gazetted", "J&K UT"),
            NativeJkHoliday("jk-11", "2026-10-07", "Urs Shah-i-Hamdan (RA)", "Local", "Kashmir Province"),
            NativeJkHoliday("jk-12", "2026-10-26", "Accession Day", "Gazetted", "J&K UT"),
            NativeJkHoliday("jk-13", "2026-11-02", "Urs Sheikh Noor-ud-Din Wali (RA)", "Local", "Kashmir Province"),
            NativeJkHoliday("jk-14", "2026-11-08", "Diwali", "Gazetted", "J&K UT"),
            NativeJkHoliday("jk-15", "2026-11-14", "Children's Day & Science Exhibition", "Event", "School"),
            NativeJkHoliday("jk-16", "2026-12-25", "Christmas Day", "Gazetted", "J&K UT"),
            NativeJkHoliday("jk-17", "2027-01-26", "Republic Day", "Gazetted", "J&K UT"),
            NativeJkHoliday("jk-18", "2027-08-15", "Independence Day", "Gazetted", "J&K UT"),
            NativeJkHoliday("jk-19", "2027-09-05", "Teachers Day Celebration", "Event", "School"),
            NativeJkHoliday("jk-20", "2027-10-02", "Mahatma Gandhi Jayanti", "Gazetted", "J&K UT")
        )
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .background(Color(0xFFF8FAFC))
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text(
            text = "Teachers Manual & J&K Calendar",
            style = MaterialTheme.typography.titleLarge,
            fontWeight = FontWeight.Bold,
            color = Color(0xFF0F172A)
        )

        // Sub-tab switcher
        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(ManualSubTab.entries) { tab ->
                val selected = activeTab == tab
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = if (selected) Color(0xFF0F172A) else Color.White,
                    border = BorderStroke(1.dp, if (selected) Color(0xFF0F172A) else Color(0xFFCBD5E1)),
                    modifier = Modifier.clickable { activeTab = tab }
                ) {
                    Text(
                        text = tab.label,
                        color = if (selected) Color.White else Color(0xFF334155),
                        style = MaterialTheme.typography.labelLarge,
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 9.dp)
                    )
                }
            }
        }

        when (activeTab) {
            ManualSubTab.MANUAL -> {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(MANUAL_SECTIONS) { section ->
                        val active = section == selectedSection
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = if (active) Color(0xFFE2E8F0) else Color.White,
                            border = BorderStroke(1.dp, Color(0xFFCBD5E1)),
                            modifier = Modifier.clickable { selectedSection = section }
                        ) {
                            Text(
                                text = section,
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                                color = Color(0xFF0F172A),
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp)
                            )
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = selectedSection,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = Color(0xFF0F172A)
                    )
                    Button(
                        onClick = { showAddForm = !showAddForm },
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF0F172A)),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                    ) {
                        Text(if (showAddForm) "Close" else "+ Add Entry")
                    }
                }

                if (showAddForm) {
                    Card(
                        colors = CardDefaults.cardColors(containerColor = Color.White),
                        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedTextField(
                                value = newEntryTitle,
                                onValueChange = { newEntryTitle = it },
                                label = { Text("Entry Title") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            OutlinedTextField(
                                value = newEntryDetails,
                                onValueChange = { newEntryDetails = it },
                                label = { Text("Details & Remarks") },
                                modifier = Modifier.fillMaxWidth()
                            )
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.End
                            ) {
                                TextButton(onClick = { showAddForm = false }) { Text("Cancel") }
                                Button(
                                    onClick = {
                                        if (newEntryTitle.isNotBlank()) {
                                            manualEntries.add(
                                                0,
                                                NativeManualEntry(
                                                    id = "nat-${System.currentTimeMillis()}",
                                                    sectionTitle = selectedSection,
                                                    date = todayIso,
                                                    title = newEntryTitle.trim(),
                                                    details = newEntryDetails.trim(),
                                                    status = "Saved"
                                                )
                                            )
                                            newEntryTitle = ""
                                            newEntryDetails = ""
                                            showAddForm = false
                                        }
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF0F172A))
                                ) {
                                    Text("Save")
                                }
                            }
                        }
                    }
                }

                val filteredEntries = manualEntries.filter { it.sectionTitle == selectedSection }
                LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    if (filteredEntries.isEmpty()) {
                        item {
                            Text(
                                text = "No entries recorded in $selectedSection yet. Tap '+ Add Entry' to log one.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = Color(0xFF64748B),
                                modifier = Modifier.padding(vertical = 16.dp)
                            )
                        }
                    } else {
                        items(filteredEntries, key = { it.id }) { entry ->
                            Card(
                                colors = CardDefaults.cardColors(containerColor = Color.White),
                                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(modifier = Modifier.padding(14.dp)) {
                                    Text(
                                        text = entry.title,
                                        style = MaterialTheme.typography.titleSmall,
                                        fontWeight = FontWeight.SemiBold,
                                        color = Color(0xFF0F172A)
                                    )
                                    Text(
                                        text = "${entry.date} · ${entry.status}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = Color(0xFF64748B)
                                    )
                                    if (entry.details.isNotBlank()) {
                                        Spacer(modifier = Modifier.height(6.dp))
                                        Text(
                                            text = entry.details,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = Color(0xFF334155)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }

            ManualSubTab.JK_HOLIDAYS -> {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "J&K Holiday Calendar ($selectedYear)",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = Color(0xFF0F172A)
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf(2026, 2027).forEach { yr ->
                            Surface(
                                shape = RoundedCornerShape(8.dp),
                                color = if (selectedYear == yr) Color(0xFF991B1B) else Color.White,
                                border = BorderStroke(1.dp, Color(0xFFCBD5E1)),
                                modifier = Modifier.clickable { selectedYear = yr }
                            ) {
                                Text(
                                    text = "$yr",
                                    color = if (selectedYear == yr) Color.White else Color(0xFF334155),
                                    style = MaterialTheme.typography.labelMedium,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                                )
                            }
                        }
                    }
                }

                // Colour legend matching required red holidays & blue events
                Text(
                    text = "Red: Gazetted, Local, School Holidays & Sundays  |  Blue: Special School Events",
                    style = MaterialTheme.typography.labelSmall,
                    color = Color(0xFF475569)
                )

                val yearList = jkHolidays.filter { it.date.startsWith("$selectedYear-") }
                LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    items(yearList, key = { it.id }) { item ->
                        val isEvent = item.category == "Event"
                        val bg = if (isEvent) Color(0xFFEFF6FF) else Color(0xFFFEF2F2)
                        val border = if (isEvent) Color(0xFFBFDBFE) else Color(0xFFFECACA)
                        val titleColor = if (isEvent) Color(0xFF1E40AF) else Color(0xFF991B1B)

                        Card(
                            colors = CardDefaults.cardColors(containerColor = bg),
                            border = BorderStroke(1.dp, border),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(12.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = item.name,
                                        style = MaterialTheme.typography.titleSmall,
                                        fontWeight = FontWeight.SemiBold,
                                        color = titleColor,
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    Text(
                                        text = "${item.category} · ${item.region}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = Color(0xFF475569)
                                    )
                                }
                                Text(
                                    text = item.date,
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = titleColor
                                )
                            }
                        }
                    }
                }
            }

            ManualSubTab.ATTENDANCE_CALENDAR -> {
                val cal = Calendar.getInstance()
                val daysInMonth = cal.getActualMaximum(Calendar.DAY_OF_MONTH)
                val monthPrefix = SimpleDateFormat("yyyy-MM", Locale.US).format(Date())

                val presentCount = teacherAttendance.count { it.dateIso.startsWith(monthPrefix) && it.status.equals("Present", true) }
                val lateCount = teacherAttendance.count { it.dateIso.startsWith(monthPrefix) && it.status.contains("Late", true) }
                val leaveCount = teacherAttendance.count { it.dateIso.startsWith(monthPrefix) && it.status.contains("Leave", true) }
                val absentCount = teacherAttendance.count { it.dateIso.startsWith(monthPrefix) && it.status.equals("Absent", true) }

                Card(
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = "Monthly Attendance Overview ($monthPrefix)",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.SemiBold,
                            color = Color(0xFF0F172A)
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text("Teachers: ${teachers.size}", style = MaterialTheme.typography.labelMedium, color = Color(0xFF334155))
                            Text("Present: $presentCount", style = MaterialTheme.typography.labelMedium, color = Color(0xFF15803D))
                            Text("Late: $lateCount", style = MaterialTheme.typography.labelMedium, color = Color(0xFFB45309))
                            Text("Leave: $leaveCount", style = MaterialTheme.typography.labelMedium, color = Color(0xFF1D4ED8))
                            Text("Absent: $absentCount", style = MaterialTheme.typography.labelMedium, color = Color(0xFFB91C1C))
                        }
                        HorizontalDivider(color = Color(0xFFE2E8F0))
                        Text(
                            text = "Green: Present  ·  Red: Absent  ·  Yellow: Late  ·  Blue: Leave",
                            style = MaterialTheme.typography.labelSmall,
                            color = Color(0xFF64748B)
                        )
                    }
                }

                // Compact color-coded monthly day strip
                LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    val rows = (1..daysInMonth).chunked(7)
                    items(rows) { weekDays ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            weekDays.forEach { day ->
                                val iso = "$monthPrefix-${day.toString().padStart(2, '0')}"
                                val rec = teacherAttendance.firstOrNull { it.dateIso == iso }
                                val bg = when {
                                    rec == null -> Color.White
                                    rec.status.equals("Present", true) -> Color(0xFFD1FAE5)
                                    rec.status.equals("Absent", true) -> Color(0xFFFEE2E2)
                                    rec.status.contains("Late", true) -> Color(0xFFFEF3C7)
                                    rec.status.contains("Leave", true) -> Color(0xFFDBEAFE)
                                    else -> Color.White
                                }
                                Box(
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(48.dp)
                                        .background(bg, RoundedCornerShape(8.dp)),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                        Text(
                                            text = "$day",
                                            style = MaterialTheme.typography.labelMedium,
                                            fontWeight = FontWeight.Bold,
                                            color = Color(0xFF0F172A)
                                        )
                                        if (rec != null) {
                                            Text(
                                                text = rec.status.take(1).uppercase(Locale.US),
                                                style = MaterialTheme.typography.labelSmall,
                                                color = Color(0xFF334155)
                                            )
                                        }
                                    }
                                }
                            }
                            repeat(7 - weekDays.size) {
                                Spacer(modifier = Modifier.weight(1f))
                            }
                        }
                    }
                }
            }
        }
    }
}
