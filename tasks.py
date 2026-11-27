"""
Task definitions for the AI Job Assistant.

Each task is assigned to one agent and receives the outputs of earlier tasks
through `context`, so information flows:
    analyze -> match -> improve -> interview

Placeholders like {job_role} are filled by crew.kickoff(inputs=...).
"""

from crewai import Agent, Task


def build_tasks(
    resume_analyzer: Agent,
    job_matcher: Agent,
    resume_improver: Agent,
    interview_coach: Agent,
) -> list:
    """Create the four tasks in execution order."""

    analyze_task = Task(
        description=(
            "Analyze the resume below.\n\n"
            "CANDIDATE PREFERENCES:\n"
            "- Preferred role: {job_role}\n"
            "- Location: {location}\n"
            "- Experience level: {experience_level}\n"
            "- Work arrangement: {work_arrangement}\n\n"
            "RESUME TEXT:\n{resume_text}\n\n"
            "Use only information present in the resume. If something is "
            "missing, list it under missing information instead of guessing."
        ),
        expected_output=(
            "Markdown with exactly two sections:\n"
            "## Candidate Profile - name (if present), contact info "
            "availability, a 3-4 line summary, education, work experience, "
            "projects.\n"
            "## Resume Analysis - categorized skills (technical, tools, soft), "
            "strengths, and a 'Missing Information' list (e.g. no LinkedIn, no "
            "project links, no dates, no summary)."
        ),
        agent=resume_analyzer,
    )

    match_task = Task(
        description=(
            "Using the resume analysis, match the candidate to jobs for the "
            "preferred role '{job_role}' ({experience_level}, {location}, "
            "{work_arrangement}).\n\n"
            "JOB SOURCE:\n{jobs_info}\n\n"
            "SCORING METHOD (each component 0-100):\n"
            "- required_skills (50%): share of required skills the candidate has\n"
            "- preferred_skills (15%): share of nice-to-have skills\n"
            "- experience (15%): fit with required experience level\n"
            "- education (10%): fit with education requirement\n"
            "- location_arrangement (10%): fit with location and work arrangement\n\n"
            "For EVERY job, decide the five component scores and call the "
            "Match Score Calculator tool to get the final score. Then rank "
            "jobs from highest to lowest score."
        ),
        expected_output=(
            "Markdown with exactly three sections:\n"
            "## Skill Gaps - missing or weak skills, prioritized "
            "(High/Medium/Low) with a one-line reason each.\n"
            "## Job Matches - ranked list of 5 jobs: title, company type, "
            "key requirements, why it fits.\n"
            "## Job Match Scores - a table with columns: Rank, Job, Required "
            "Skills, Preferred Skills, Experience, Education, Location/"
            "Arrangement, Final Score, Fit label."
        ),
        agent=job_matcher,
        context=[analyze_task],
    )

    improve_task = Task(
        description=(
            "Based on the resume analysis, the skill gaps and the top ranked "
            "jobs, suggest improvements to the resume for the role "
            "'{job_role}'. Be honest: do not suggest adding skills or "
            "experience the candidate does not have. Where a skill is only "
            "being learned, suggest labelling it as such."
        ),
        expected_output=(
            "Markdown with exactly one section:\n"
            "## Resume Improvement Suggestions containing these subsections:\n"
            "### Structure and Formatting\n"
            "### Recommended Keywords - keywords from the target jobs the "
            "candidate can truthfully use\n"
            "### Presenting Projects and Experience - 2-3 before/after style "
            "examples using only facts from the resume (use placeholders like "
            "[add real metric] where numbers are unknown)\n"
            "### Honesty Checklist - short reminders."
        ),
        agent=resume_improver,
        context=[analyze_task, match_task],
    )

    interview_task = Task(
        description=(
            "Prepare the candidate for interviews for '{job_role}' at "
            "'{experience_level}' level, using the resume analysis, skill "
            "gaps and top job matches. Questions must be tied to the "
            "candidate's actual projects and skills where possible."
        ),
        expected_output=(
            "Markdown with exactly one section:\n"
            "## Interview Preparation containing:\n"
            "### Technical Questions - 8 questions, each with a one-line "
            "hint on what a good answer covers\n"
            "### HR and Behavioral Questions - 5 questions with answer tips\n"
            "### Preparation Topics - prioritized study list based on the "
            "skill gaps\n"
            "### 7-Day Quick Prep Plan - short day-by-day list."
        ),
        agent=interview_coach,
        context=[analyze_task, match_task, improve_task],
    )

    return [analyze_task, match_task, improve_task, interview_task]